import {
  applyElementOffset,
  applyElementSize,
  formatElementLabel,
  getSelectableParent,
  readElementOffset,
  readElementSize,
  resetElementOffset,
  resetElementSize,
  rgbToHex
} from '../core/domActions.js';
import { readImageAsDataUrl } from '../core/fileIO.js';

function parsePxNumber(value) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
}

function normalizeHex(raw) {
  const trimmed = String(raw || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

/**
 * 初始化右侧轻量属性微调面板。
 * @param {object} options
 * @param {() => void} options.onLiveStyleChange
 * @param {(command: object) => void} [options.onCommitEdit]
 * @param {() => void} [options.onCommitStyleChange]
 * @param {() => void} options.onSelectParent
 * @param {(msg: string, type?: string) => void} options.onNotify
 */
export function createInspectorView({
  onLiveStyleChange,
  onCommitEdit,
  onCommitStyleChange,
  onSelectParent,
  onNotify
}) {
  const commitEdit = onCommitEdit || onCommitStyleChange;
  let currentEl = null;
  let currentDoc = null;
  let currentWin = null;
  let pendingStyleBaseline = null;

  const chip = document.getElementById('inspector-selected-label');
  const emptyState = document.getElementById('inspector-empty');
  const body = document.getElementById('inspector-body');
  const btnParent = document.getElementById('btn-inspector-parent');
  const btnResetStyle = document.getElementById('btn-reset-inline-style');

  const fontSizeInput = document.getElementById('prop-font-size');
  const fontUnitSelect = document.getElementById('prop-font-unit');
  const fontWeightSelect = document.getElementById('prop-font-weight');
  const lineHeightInput = document.getElementById('prop-line-height');
  const letterSpacingInput = document.getElementById('prop-letter-spacing');
  const alignButtons = Array.from(document.querySelectorAll('.align-btn[data-align]'));

  const borderRadiusInput = document.getElementById('prop-border-radius');
  const zIndexInput = document.getElementById('prop-z-index');
  const btnBringFront = document.getElementById('btn-bring-front');
  const opacityRange = document.getElementById('prop-opacity');
  const opacityVal = document.getElementById('prop-opacity-val');

  const colorPicker = document.getElementById('prop-color-picker');
  const colorText = document.getElementById('prop-color-text');
  const bgPicker = document.getElementById('prop-bg-picker');
  const bgText = document.getElementById('prop-bg-text');
  const btnBgTransparent = document.getElementById('btn-bg-transparent');

  const padRange = document.getElementById('prop-padding-range');
  const padRangeVal = document.getElementById('prop-padding-range-val');
  const padInputs = {
    top: document.getElementById('prop-pad-top'),
    right: document.getElementById('prop-pad-right'),
    bottom: document.getElementById('prop-pad-bottom'),
    left: document.getElementById('prop-pad-left')
  };

  const marRange = document.getElementById('prop-margin-range');
  const marRangeVal = document.getElementById('prop-margin-range-val');
  const marInputs = {
    top: document.getElementById('prop-mar-top'),
    right: document.getElementById('prop-mar-right'),
    bottom: document.getElementById('prop-mar-bottom'),
    left: document.getElementById('prop-mar-left')
  };

  const widthInput = document.getElementById('prop-width');
  const heightInput = document.getElementById('prop-height');
  const btnResetSize = document.getElementById('btn-reset-size');

  const offsetXInput = document.getElementById('prop-offset-x');
  const offsetYInput = document.getElementById('prop-offset-y');
  const btnResetOffset = document.getElementById('btn-reset-offset');

  const imgSection = document.getElementById('prop-image-section');
  const imgThumb = document.getElementById('prop-img-thumb');
  const imgMeta = document.getElementById('prop-img-meta');
  const imgSrcInput = document.getElementById('prop-img-src');
  const btnApplyImgSrc = document.getElementById('btn-apply-img-src');
  const imgAltInput = document.getElementById('prop-img-alt');
  const btnUploadImg = document.getElementById('btn-upload-img');
  const imgFileInput = document.getElementById('prop-img-file');

  function captureStyleBaseline() {
    if (!currentEl) return;
    if (!pendingStyleBaseline || pendingStyleBaseline.element !== currentEl) {
      pendingStyleBaseline = {
        element: currentEl,
        style: currentEl.getAttribute('style')
      };
    }
  }

  function commitStyleBaseline() {
    if (!pendingStyleBaseline) return;
    const { element, style: beforeValue } = pendingStyleBaseline;
    pendingStyleBaseline = null;
    const afterValue = element.getAttribute('style');
    if (afterValue !== beforeValue) {
      commitEdit?.({
        type: 'attr',
        element,
        attrName: 'style',
        beforeValue,
        afterValue
      });
    }
  }

  function applyLive(fn) {
    if (!currentEl) return;
    captureStyleBaseline();
    fn(currentEl);
    onLiveStyleChange();
  }

  function applyAndCommit(fn) {
    if (!currentEl) return;
    captureStyleBaseline();
    fn(currentEl);
    onLiveStyleChange();
    commitStyleBaseline();
  }

  function commitAttrChange(attrName, nextValue) {
    if (!currentEl) return;
    const beforeValue = currentEl.getAttribute(attrName);
    currentEl.setAttribute(attrName, nextValue);
    const afterValue = currentEl.getAttribute(attrName);
    if (afterValue !== beforeValue) {
      commitEdit?.({
        type: 'attr',
        element: currentEl,
        attrName,
        beforeValue,
        afterValue
      });
    }
  }

  function syncFontSizeField(cs) {
    const inlineSize = currentEl.style.fontSize;
    if (inlineSize && inlineSize.endsWith('rem')) {
      fontUnitSelect.value = 'rem';
      fontSizeInput.value = String(parsePxNumber(inlineSize));
    } else {
      fontUnitSelect.value = 'px';
      fontSizeInput.value = String(parsePxNumber(cs.fontSize));
    }
  }

  function syncLineHeightField(cs) {
    const pxFont = parsePxNumber(cs.fontSize) || 16;
    if (cs.lineHeight === 'normal') {
      lineHeightInput.value = '1.5';
      return;
    }
    const lhPx = parsePxNumber(cs.lineHeight);
    const ratio = Math.round((lhPx / pxFont) * 100) / 100;
    lineHeightInput.value = String(ratio > 0 ? ratio : 1.5);
  }

  function updateRangeTrack(rangeEl) {
    const min = Number(rangeEl.min) || 0;
    const max = Number(rangeEl.max) || 96;
    const val = Number(rangeEl.value) || 0;
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    rangeEl.style.setProperty('--range-pct', `${Math.min(100, Math.max(0, pct))}%`);
  }

  function syncSpacingGroup(cs, prefix, rangeEl, rangeValEl, sideInputs) {
    const top = Math.round(parsePxNumber(cs[`${prefix}Top`]));
    const right = Math.round(parsePxNumber(cs[`${prefix}Right`]));
    const bottom = Math.round(parsePxNumber(cs[`${prefix}Bottom`]));
    const left = Math.round(parsePxNumber(cs[`${prefix}Left`]));

    sideInputs.top.value = String(top);
    sideInputs.right.value = String(right);
    sideInputs.bottom.value = String(bottom);
    sideInputs.left.value = String(left);

    const avg = Math.round((top + right + bottom + left) / 4);
    rangeEl.value = String(Math.min(96, Math.max(0, avg)));
    rangeValEl.textContent = `${avg}px`;
    updateRangeTrack(rangeEl);
  }

  function syncImageSection() {
    if (!currentEl || currentEl.tagName !== 'IMG') {
      imgSection.classList.add('hidden');
      return;
    }
    imgSection.classList.remove('hidden');
    const src = currentEl.getAttribute('src') || '';
    imgThumb.src = src;
    imgSrcInput.value = src.startsWith('data:') ? `[Base64 内嵌图片 · ${src.length} 字符]` : src;
    imgAltInput.value = currentEl.getAttribute('alt') || '';
    const w = currentEl.naturalWidth || currentEl.width || 0;
    const h = currentEl.naturalHeight || currentEl.height || 0;
    imgMeta.textContent = w && h ? `${w} × ${h} px` : '等待加载尺寸';
  }

  function update(el, win, doc) {
    commitStyleBaseline();
    currentEl = el && el.isConnected ? el : null;
    currentWin = win || null;
    currentDoc = doc || null;

    if (!currentEl || !currentWin) {
      chip.textContent = '未选中';
      btnParent.disabled = true;
      emptyState.classList.remove('hidden');
      body.classList.add('hidden');
      return;
    }

    chip.textContent = formatElementLabel(currentEl);
    emptyState.classList.add('hidden');
    body.classList.remove('hidden');
    btnParent.disabled = !getSelectableParent(currentEl, currentDoc);

    const cs = currentWin.getComputedStyle(currentEl);
    syncFontSizeField(cs);

    const weight = String(parseInt(cs.fontWeight, 10) || 400);
    fontWeightSelect.value =
      Array.from(fontWeightSelect.options).some((opt) => opt.value === weight) ? weight : '400';

    syncLineHeightField(cs);
    letterSpacingInput.value =
      cs.letterSpacing === 'normal' ? '0' : String(parsePxNumber(cs.letterSpacing));
    borderRadiusInput.value = String(Math.round(parsePxNumber(cs.borderRadius)));
    zIndexInput.value = cs.zIndex === 'auto' ? '0' : String(parseInt(cs.zIndex, 10) || 0);
    const opNum = parseFloat(cs.opacity);
    const opPct = Math.round((Number.isFinite(opNum) ? opNum : 1) * 100);
    opacityRange.value = String(Math.min(100, Math.max(0, opPct)));
    opacityVal.textContent = `${opacityRange.value}%`;
    updateRangeTrack(opacityRange);

    const align = cs.textAlign === 'start' ? 'left' : cs.textAlign;
    for (const btn of alignButtons) {
      btn.classList.toggle('active', btn.dataset.align === align);
    }

    const fg = rgbToHex(cs.color);
    colorPicker.value = fg.hex;
    colorText.value = fg.hex;

    const bg = rgbToHex(cs.backgroundColor);
    bgPicker.value = bg.hex;
    bgText.value = bg.isTransparent ? 'transparent' : bg.hex;

    syncSpacingGroup(cs, 'padding', padRange, padRangeVal, padInputs);
    syncSpacingGroup(cs, 'margin', marRange, marRangeVal, marInputs);
    syncSizeFields();
    syncOffsetFields();
    syncImageSection();
  }

  function syncSizeFields() {
    if (!currentEl || !currentWin) return;
    const size = readElementSize(currentEl, currentWin);
    widthInput.value = String(size.width);
    heightInput.value = String(size.height);
  }

  function syncOffsetFields() {
    if (!currentEl || !currentWin) return;
    const offset = readElementOffset(currentEl, currentWin);
    offsetXInput.value = String(offset.x);
    offsetYInput.value = String(offset.y);
  }

  // 事件绑定：排版
  btnParent.addEventListener('click', () => onSelectParent());
  btnResetStyle.addEventListener('click', () => {
    if (!currentEl) return;
    captureStyleBaseline();
    currentEl.removeAttribute('style');
    commitStyleBaseline();
    update(currentEl, currentWin, currentDoc);
    onLiveStyleChange();
    onNotify('已清除该元素的内联微调样式。');
  });

  function applySizeFromInput(axis, inputEl, commit) {
    if (!currentEl || !currentWin) return;
    const val = parseFloat(inputEl.value);
    if (!Number.isFinite(val) || val < 1) return;
    captureStyleBaseline();
    applyElementSize(
      currentEl,
      axis === 'width' ? { width: val } : { height: val },
      currentWin
    );
    onLiveStyleChange();
    if (commit) commitStyleBaseline();
  }

  widthInput.addEventListener('input', () => applySizeFromInput('width', widthInput, false));
  heightInput.addEventListener('input', () => applySizeFromInput('height', heightInput, false));
  widthInput.addEventListener('change', () => applySizeFromInput('width', widthInput, true));
  heightInput.addEventListener('change', () => applySizeFromInput('height', heightInput, true));

  btnResetSize.addEventListener('click', () => {
    if (!currentEl || !currentWin) return;
    captureStyleBaseline();
    resetElementSize(currentEl);
    syncSizeFields();
    onLiveStyleChange();
    commitStyleBaseline();
    onNotify('已恢复自适应尺寸。');
  });

  function applyOffsetFromInputs(commit) {
    if (!currentEl || !currentWin) return;
    const x = parseFloat(offsetXInput.value);
    const y = parseFloat(offsetYInput.value);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    captureStyleBaseline();
    applyElementOffset(currentEl, { x, y }, currentWin);
    onLiveStyleChange();
    if (commit) commitStyleBaseline();
  }

  offsetXInput.addEventListener('input', () => applyOffsetFromInputs(false));
  offsetYInput.addEventListener('input', () => applyOffsetFromInputs(false));
  offsetXInput.addEventListener('change', () => applyOffsetFromInputs(true));
  offsetYInput.addEventListener('change', () => applyOffsetFromInputs(true));

  btnResetOffset.addEventListener('click', () => {
    if (!currentEl || !currentWin) return;
    captureStyleBaseline();
    resetElementOffset(currentEl);
    syncOffsetFields();
    onLiveStyleChange();
    commitStyleBaseline();
    onNotify('位置偏移已归零。');
  });

  function commitFontSize() {
    const val = parseFloat(fontSizeInput.value);
    if (!Number.isFinite(val) || val <= 0) return;
    const unit = fontUnitSelect.value;
    applyAndCommit((el) => {
      el.style.fontSize = `${val}${unit}`;
    });
  }

  fontSizeInput.addEventListener('input', () => {
    const val = parseFloat(fontSizeInput.value);
    if (!Number.isFinite(val) || val <= 0) return;
    applyLive((el) => {
      el.style.fontSize = `${val}${fontUnitSelect.value}`;
    });
  });
  fontSizeInput.addEventListener('change', commitFontSize);
  fontUnitSelect.addEventListener('change', () => {
    if (!currentEl || !currentWin) return;
    const cs = currentWin.getComputedStyle(currentEl);
    const px = parsePxNumber(cs.fontSize) || 16;
    const nextVal = fontUnitSelect.value === 'rem' ? Math.round((px / 16) * 100) / 100 : Math.round(px);
    fontSizeInput.value = String(nextVal);
    commitFontSize();
  });

  fontWeightSelect.addEventListener('change', () => {
    applyAndCommit((el) => {
      el.style.fontWeight = fontWeightSelect.value;
    });
  });

  lineHeightInput.addEventListener('input', () => {
    const val = parseFloat(lineHeightInput.value);
    if (!Number.isFinite(val) || val <= 0) return;
    applyLive((el) => {
      el.style.lineHeight = String(val);
    });
  });
  lineHeightInput.addEventListener('change', () => {
    const val = parseFloat(lineHeightInput.value);
    if (!Number.isFinite(val) || val <= 0) return;
    applyAndCommit((el) => {
      el.style.lineHeight = String(val);
    });
  });

  letterSpacingInput.addEventListener('input', () => {
    const val = parseFloat(letterSpacingInput.value);
    if (!Number.isFinite(val)) return;
    applyLive((el) => {
      el.style.letterSpacing = `${val}px`;
    });
  });
  letterSpacingInput.addEventListener('change', () => {
    const val = parseFloat(letterSpacingInput.value);
    if (!Number.isFinite(val)) return;
    applyAndCommit((el) => {
      el.style.letterSpacing = `${val}px`;
    });
  });

  borderRadiusInput.addEventListener('input', () => {
    const val = parseFloat(borderRadiusInput.value);
    if (!Number.isFinite(val) || val < 0) return;
    applyLive((el) => {
      el.style.borderRadius = `${val}px`;
    });
  });
  borderRadiusInput.addEventListener('change', () => {
    const val = parseFloat(borderRadiusInput.value);
    if (!Number.isFinite(val) || val < 0) return;
    applyAndCommit((el) => {
      el.style.borderRadius = `${val}px`;
    });
  });

  function applyZIndex(val, commit) {
    if (!currentEl || !currentWin || !Number.isFinite(val)) return;
    const fn = (el) => {
      if (!el.style.position && currentWin.getComputedStyle(el).position === 'static') {
        el.style.position = 'relative';
      }
      el.style.zIndex = String(Math.round(val));
    };
    if (commit) applyAndCommit(fn);
    else applyLive(fn);
  }

  zIndexInput.addEventListener('input', () => applyZIndex(parseInt(zIndexInput.value, 10), false));
  zIndexInput.addEventListener('change', () => applyZIndex(parseInt(zIndexInput.value, 10), true));

  btnBringFront.addEventListener('click', () => {
    if (!currentEl || !currentWin) return;
    const siblings = Array.from(currentEl.parentElement?.children || []);
    let maxZ = 0;
    for (const sib of siblings) {
      if (sib === currentEl) continue;
      const z = parseInt(currentWin.getComputedStyle(sib).zIndex, 10);
      if (Number.isFinite(z) && z > maxZ) maxZ = z;
    }
    const nextZ = Math.max(maxZ + 1, 1);
    zIndexInput.value = String(nextZ);
    applyZIndex(nextZ, true);
    onNotify(`已将元素置顶 (z-index: ${nextZ})。`);
  });

  opacityRange.addEventListener('input', () => {
    const pct = Math.min(100, Math.max(0, Math.round(Number(opacityRange.value) || 0)));
    opacityVal.textContent = `${pct}%`;
    updateRangeTrack(opacityRange);
    applyLive((el) => {
      el.style.opacity = String(pct / 100);
    });
  });
  opacityRange.addEventListener('change', commitStyleBaseline);

  for (const btn of alignButtons) {
    btn.addEventListener('click', () => {
      const targetAlign = btn.dataset.align;
      for (const b of alignButtons) {
        b.classList.toggle('active', b === btn);
      }
      applyAndCommit((el) => {
        el.style.textAlign = targetAlign;
      });
    });
  }

  // 事件绑定：颜色
  colorPicker.addEventListener('input', () => {
    colorText.value = colorPicker.value;
    applyLive((el) => {
      el.style.color = colorPicker.value;
    });
  });
  colorPicker.addEventListener('change', commitStyleBaseline);
  colorText.addEventListener('change', () => {
    const hex = normalizeHex(colorText.value);
    if (!hex) return;
    colorPicker.value = hex;
    colorText.value = hex;
    applyAndCommit((el) => {
      el.style.color = hex;
    });
  });

  bgPicker.addEventListener('input', () => {
    bgText.value = bgPicker.value;
    applyLive((el) => {
      el.style.backgroundColor = bgPicker.value;
    });
  });
  bgPicker.addEventListener('change', commitStyleBaseline);
  bgText.addEventListener('change', () => {
    const raw = bgText.value.trim().toLowerCase();
    if (raw === 'transparent') {
      applyAndCommit((el) => {
        el.style.backgroundColor = 'transparent';
      });
      return;
    }
    const hex = normalizeHex(raw);
    if (!hex) return;
    bgPicker.value = hex;
    bgText.value = hex;
    applyAndCommit((el) => {
      el.style.backgroundColor = hex;
    });
  });
  btnBgTransparent.addEventListener('click', () => {
    bgText.value = 'transparent';
    applyAndCommit((el) => {
      el.style.backgroundColor = 'transparent';
    });
  });

  // 事件绑定：间距滑块与四向输入
  function bindSpacingControl(propName, rangeEl, rangeValEl, sideInputs) {
    rangeEl.addEventListener('input', () => {
      const px = `${rangeEl.value}px`;
      rangeValEl.textContent = px;
      updateRangeTrack(rangeEl);
      for (const key of Object.keys(sideInputs)) {
        sideInputs[key].value = rangeEl.value;
      }
      applyLive((el) => {
        el.style[propName] = px;
      });
    });
    rangeEl.addEventListener('change', commitStyleBaseline);

    for (const [side, input] of Object.entries(sideInputs)) {
      const styleKey = `${propName}${side[0].toUpperCase()}${side.slice(1)}`;
      input.addEventListener('input', () => {
        const val = parseFloat(input.value);
        if (!Number.isFinite(val)) return;
        applyLive((el) => {
          el.style[styleKey] = `${val}px`;
        });
      });
      input.addEventListener('change', commitStyleBaseline);
    }
  }

  bindSpacingControl('padding', padRange, padRangeVal, padInputs);
  bindSpacingControl('margin', marRange, marRangeVal, marInputs);

  // 事件绑定：图片专属
  btnApplyImgSrc.addEventListener('click', () => {
    if (!currentEl || currentEl.tagName !== 'IMG') return;
    const raw = imgSrcInput.value.trim();
    if (!raw || raw.startsWith('[Base64 内嵌图片')) {
      onNotify('请输入有效的图片 URL。', 'error');
      return;
    }
    commitAttrChange('src', raw);
    syncImageSection();
    onNotify('图片地址已更新。', 'success');
  });

  imgAltInput.addEventListener('change', () => {
    if (!currentEl || currentEl.tagName !== 'IMG') return;
    commitAttrChange('alt', imgAltInput.value);
  });

  btnUploadImg.addEventListener('click', () => {
    imgFileInput.value = '';
    imgFileInput.click();
  });

  imgFileInput.addEventListener('change', async () => {
    const file = imgFileInput.files?.[0];
    if (!file || !currentEl || currentEl.tagName !== 'IMG') return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      commitAttrChange('src', dataUrl);
      syncImageSection();
      onNotify('本地图片已转码并内嵌到 HTML。', 'success');
    } catch (error) {
      onNotify(error.message, 'error');
    }
  });

  return { update, syncOffsetFields, syncSizeFields };
}
