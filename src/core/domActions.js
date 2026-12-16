import { ATTR_PREFIX, CLASS_PREFIX, INTERNAL_ATTR } from './serializer.js';

const NON_TEXT_EDITABLE_TAGS = new Set([
  'HTML',
  'BODY',
  'IMG',
  'SVG',
  'PATH',
  'VIDEO',
  'AUDIO',
  'CANVAS',
  'IFRAME',
  'HR',
  'BR',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'LINK',
  'META'
]);

/**
 * 判断节点是否为编辑器注入的内部节点。
 * @param {Node|null} node
 * @returns {boolean}
 */
export function isInternalNode(node) {
  if (!node || node.nodeType !== 1) return false;
  return Boolean(node.closest(`[${INTERNAL_ATTR}]`));
}

/**
 * 计算元素相对于 body 的非内部子元素索引路径，用于 Undo/Redo 后恢复选中态。
 * @param {Element|null} el
 * @param {Element|null} rootBody
 * @returns {number[]|null}
 */
export function getElementPath(el, rootBody) {
  if (!el || !rootBody || !rootBody.contains(el) || el === rootBody) {
    return null;
  }
  const path = [];
  let current = el;
  while (current && current !== rootBody) {
    const parent = current.parentElement;
    if (!parent) return null;
    const cleanChildren = Array.from(parent.children).filter(
      (child) => !child.hasAttribute(INTERNAL_ATTR)
    );
    const idx = cleanChildren.indexOf(current);
    if (idx === -1) return null;
    path.unshift(idx);
    current = parent;
  }
  return path;
}

/**
 * 根据路径重新定位 body 内的元素。
 * @param {number[]|null} path
 * @param {Element|null} rootBody
 * @returns {Element|null}
 */
export function resolveElementPath(path, rootBody) {
  if (!Array.isArray(path) || !rootBody) return null;
  let current = rootBody;
  for (const idx of path) {
    const cleanChildren = Array.from(current.children).filter(
      (child) => !child.hasAttribute(INTERNAL_ATTR)
    );
    if (idx < 0 || idx >= cleanChildren.length) return null;
    current = cleanChildren[idx];
  }
  return current === rootBody ? null : current;
}

/**
 * 判断元素是否允许双击开启富文本/纯文本就地编辑。
 * @param {Element|null} el
 * @returns {boolean}
 */
export function isEditableTextElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (isInternalNode(el)) return false;
  return !NON_TEXT_EDITABLE_TAGS.has(el.tagName);
}

/**
 * 获取紧邻的前/后同级元素（跳过编辑器内部节点）。
 * @param {Element|null} el
 * @param {'prev'|'next'} direction
 * @returns {Element|null}
 */
export function getAdjacentSibling(el, direction) {
  if (!el) return null;
  let sibling = direction === 'prev' ? el.previousElementSibling : el.nextElementSibling;
  while (sibling && isInternalNode(sibling)) {
    sibling = direction === 'prev' ? sibling.previousElementSibling : sibling.nextElementSibling;
  }
  return sibling;
}

export function canMoveUp(el) {
  return Boolean(getAdjacentSibling(el, 'prev'));
}

export function canMoveDown(el) {
  return Boolean(getAdjacentSibling(el, 'next'));
}

/**
 * 在同级兄弟节点间上移。
 * @param {Element} el
 * @returns {boolean}
 */
export function moveElementUp(el) {
  const prev = getAdjacentSibling(el, 'prev');
  if (!prev || !el.parentNode) return false;
  el.parentNode.insertBefore(el, prev);
  return true;
}

/**
 * 在同级兄弟节点间下移。
 * @param {Element} el
 * @returns {boolean}
 */
export function moveElementDown(el) {
  const next = getAdjacentSibling(el, 'next');
  if (!next || !el.parentNode) return false;
  el.parentNode.insertBefore(next, el);
  return true;
}

/**
 * 清理克隆节点中的编辑器临时属性和状态类，避免复制出带选中态的副本。
 */
function stripTransientEditorMarkers(root) {
  const nodes = [root, ...root.querySelectorAll('*')];
  for (const node of nodes) {
    if (node.hasAttribute(INTERNAL_ATTR)) {
      node.remove();
      continue;
    }
    for (const attr of Array.from(node.attributes)) {
      if (attr.name.startsWith(ATTR_PREFIX)) {
        node.removeAttribute(attr.name);
      }
    }
    if (node.hasAttribute('class')) {
      const kept = Array.from(node.classList).filter((c) => !c.startsWith(CLASS_PREFIX));
      if (kept.length > 0) {
        node.setAttribute('class', kept.join(' '));
      } else {
        node.removeAttribute('class');
      }
    }
  }
}

/**
 * 深拷贝元素并紧接在原元素之后插入，同时去重根 id。
 * @param {Element} el
 * @returns {Element|null}
 */
export function duplicateElement(el) {
  if (!el || !el.parentNode) return null;
  const clone = el.cloneNode(true);
  stripTransientEditorMarkers(clone);
  if (clone.id) {
    clone.id = `${clone.id}-copy`;
  }
  el.after(clone);
  return clone;
}

/**
 * 在目标元素后插入一段干净的可编辑文本块。
 * @param {Element|null} target
 * @param {Document|null} doc
 * @returns {Element|null}
 */
export function insertTextElementAfter(target, doc) {
  if (!target || !doc || !target.parentNode) return null;
  const p = doc.createElement('p');
  p.textContent = '双击编辑新增文本';
  target.after(p);
  return p;
}

/**
 * 删除元素。
 * @param {Element} el
 */
export function deleteElement(el) {
  if (!el) return;
  el.remove();
}

/**
 * 获取可向上选中的父元素（排除 body 与 html）。
 * @param {Element|null} el
 * @param {Document|null} doc
 * @returns {Element|null}
 */
export function getSelectableParent(el, doc) {
  if (!el || !doc) return null;
  const parent = el.parentElement;
  if (!parent || parent === doc.body || parent === doc.documentElement) {
    return null;
  }
  return parent;
}

/**
 * 生成易读的元素标签徽标（如 h1.title / img#hero）。
 * @param {Element|null} el
 * @returns {string}
 */
export function formatElementLabel(el) {
  if (!el || el.nodeType !== 1) return '';
  const tag = el.tagName.toLowerCase();
  if (el.id) {
    return `${tag}#${el.id}`;
  }
  const cleanClass = Array.from(el.classList).find((cls) => !cls.startsWith(CLASS_PREFIX));
  return cleanClass ? `${tag}.${cleanClass}` : tag;
}

/**
 * 将 getComputedStyle 返回的 rgb/rgba 字符串转换为 hex 与透明标记。
 * @param {string} colorStr
 * @returns {{ hex: string, isTransparent: boolean }}
 */
export function rgbToHex(colorStr) {
  if (!colorStr || colorStr === 'transparent') {
    return { hex: '#ffffff', isTransparent: true };
  }
  const match = colorStr.match(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i
  );
  if (!match) {
    return { hex: '#000000', isTransparent: false };
  }
  const alpha = match[4] !== undefined ? parseFloat(match[4]) : 1;
  if (alpha === 0) {
    return { hex: '#ffffff', isTransparent: true };
  }
  const toHex = (n) => Math.min(255, Math.max(0, Number(n))).toString(16).padStart(2, '0');
  return {
    hex: `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`,
    isTransparent: false
  };
}

/**
 * 计算拖拽位移增量，按住 Shift 时锁定为水平或垂直单轴移动。
 * @param {{ startX: number, startY: number, currentX: number, currentY: number, shiftKey?: boolean }} params
 * @returns {{ dx: number, dy: number }}
 */
export function computeDragDelta({ startX, startY, currentX, currentY, shiftKey = false }) {
  let dx = Math.round(currentX - startX);
  let dy = Math.round(currentY - startY);
  if (shiftKey) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      dy = 0;
    } else {
      dx = 0;
    }
  }
  return { dx, dy };
}

function parsePixelOffset(inlineValue, computedValue) {
  const inlineNum = parseFloat(inlineValue);
  if (Number.isFinite(inlineNum)) return inlineNum;
  if (computedValue && computedValue !== 'auto') {
    const compNum = parseFloat(computedValue);
    if (Number.isFinite(compNum)) return compNum;
  }
  return 0;
}

/**
 * 读取元素当前定位偏移量与计算定位类型。
 * @param {Element} el
 * @param {Window} win
 * @returns {{ x: number, y: number, position: string }}
 */
export function readElementOffset(el, win) {
  const cs = win.getComputedStyle(el);
  return {
    x: Math.round(parsePixelOffset(el.style.left, cs.left)),
    y: Math.round(parsePixelOffset(el.style.top, cs.top)),
    position: cs.position || 'static'
  };
}

/**
 * 非破坏性应用像素偏移：static 元素自动启用 position: relative 而不打乱周围文档流。
 * @param {Element} el
 * @param {{ x: number, y: number }} offset
 * @param {Window} win
 */
export function applyElementOffset(el, { x, y }, win) {
  if (!el) return;
  if (!el.style.position && win.getComputedStyle(el).position === 'static') {
    el.style.position = 'relative';
  }
  el.style.left = `${Math.round(x)}px`;
  el.style.top = `${Math.round(y)}px`;
}

/**
 * 清除元素上的位移偏移并尽量还原默认定位。
 * @param {Element} el
 */
export function resetElementOffset(el) {
  if (!el) return;
  el.style.left = '';
  el.style.top = '';
  if (el.style.position === 'relative') {
    el.style.position = '';
  }
  if ((el.getAttribute('style') || '').trim() === '') {
    el.removeAttribute('style');
  }
}

function parseCssPx(value) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clampScale(value) {
  return Number.isFinite(value) && value >= 0.05 && value <= 10 ? value : 1;
}

/**
 * 探测元素及其祖先 CSS transform 缩放系数（用于缩放舞台的坐标补偿）。
 * @param {Element|null} el
 * @returns {{ scaleX: number, scaleY: number }}
 */
export function readElementScale(el) {
  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (cur.offsetWidth > 0 && cur.offsetHeight > 0 && typeof cur.getBoundingClientRect === 'function') {
      const rect = cur.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return {
          scaleX: clampScale(rect.width / cur.offsetWidth),
          scaleY: clampScale(rect.height / cur.offsetHeight)
        };
      }
    }
    cur = cur.parentElement;
  }
  return { scaleX: 1, scaleY: 1 };
}

/**
 * 读取元素当前逻辑像素尺寸（自动扣除祖先 CSS transform 缩放）。
 * @param {Element|null} el
 * @param {Window|null} win
 * @returns {{ width: number, height: number }}
 */
export function readElementSize(el, win) {
  if (!el) return { width: 0, height: 0 };
  const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
  if (rect && (rect.width > 0 || rect.height > 0)) {
    const { scaleX, scaleY } = readElementScale(el);
    return {
      width: Math.round(rect.width / scaleX),
      height: Math.round(rect.height / scaleY)
    };
  }
  const cs = win?.getComputedStyle?.(el);
  return {
    width: Math.round(parseCssPx(cs?.width)),
    height: Math.round(parseCssPx(cs?.height))
  };
}

/**
 * 根据拖拽手柄方向与增量计算目标外框尺寸与锚点位移。
 */
export function computeResizeRect({
  startWidth,
  startHeight,
  startX = 0,
  startY = 0,
  dx = 0,
  dy = 0,
  direction,
  lockAspect = false,
  minSize = 24
}) {
  const hasE = direction.includes('e');
  const hasW = direction.includes('w');
  const hasS = direction.includes('s');
  const hasN = direction.includes('n');
  const changeWidth = hasE || hasW;
  const changeHeight = hasS || hasN;

  let width = startWidth;
  if (hasE) width = Math.max(minSize, Math.round(startWidth + dx));
  else if (hasW) width = Math.max(minSize, Math.round(startWidth - dx));

  let height = startHeight;
  if (hasS) height = Math.max(minSize, Math.round(startHeight + dy));
  else if (hasN) height = Math.max(minSize, Math.round(startHeight - dy));

  if (lockAspect && changeWidth && changeHeight && startWidth > 0 && startHeight > 0) {
    const ratio = startWidth / startHeight;
    if (Math.abs(width / startWidth - 1) >= Math.abs(height / startHeight - 1)) {
      height = Math.max(minSize, Math.round(width / ratio));
      if (height === minSize && Math.round(height * ratio) > width) {
        width = Math.max(minSize, Math.round(height * ratio));
      }
    } else {
      width = Math.max(minSize, Math.round(height * ratio));
      if (width === minSize && Math.round(width / ratio) > height) {
        height = Math.max(minSize, Math.round(width / ratio));
      }
    }
  }

  const offsetX = hasW ? Math.round(startX - (width - startWidth)) : startX;
  const offsetY = hasN ? Math.round(startY - (height - startHeight)) : startY;

  return {
    width,
    height,
    offsetX,
    offsetY,
    changeWidth,
    changeHeight,
    changeX: hasW,
    changeY: hasN
  };
}

/**
 * 应用目标外框宽高（自动兼容 inline/content-box、突破 max-width 并防止 Flex 压缩）。
 * @param {Element} el
 * @param {{ width?: number, height?: number }} size
 * @param {Window|null} win
 */
export function applyElementSize(el, { width, height }, win) {
  if (!el) return;
  const cs = win?.getComputedStyle?.(el);
  if (cs?.display === 'inline') {
    el.style.display = 'inline-block';
  }
  const isBorderBox = cs?.boxSizing === 'border-box';

  if (Number.isFinite(width)) {
    const padBorderX = isBorderBox
      ? 0
      : parseCssPx(cs?.paddingLeft) +
        parseCssPx(cs?.paddingRight) +
        parseCssPx(cs?.borderLeftWidth) +
        parseCssPx(cs?.borderRightWidth);
    el.style.width = `${Math.max(0, Math.round(width - padBorderX))}px`;
    if (cs?.maxWidth && cs.maxWidth !== 'none') {
      el.style.maxWidth = 'none';
    }
    const parentCs = el.parentElement ? win?.getComputedStyle?.(el.parentElement) : null;
    if (parentCs?.display?.includes('flex')) {
      el.style.flexShrink = '0';
    }
  }

  if (Number.isFinite(height)) {
    const padBorderY = isBorderBox
      ? 0
      : parseCssPx(cs?.paddingTop) +
        parseCssPx(cs?.paddingBottom) +
        parseCssPx(cs?.borderTopWidth) +
        parseCssPx(cs?.borderBottomWidth);
    el.style.height = `${Math.max(0, Math.round(height - padBorderY))}px`;
    if (cs?.maxHeight && cs.maxHeight !== 'none') {
      el.style.maxHeight = 'none';
    }
  }
}

/**
 * 清除固定宽高与约束覆盖，恢复元素自适应尺寸。
 * @param {Element|null} el
 */
export function resetElementSize(el) {
  if (!el) return;
  el.style.width = '';
  el.style.height = '';
  el.style.maxWidth = '';
  el.style.maxHeight = '';
  el.style.flexShrink = '';
  if ((el.getAttribute('style') || '').trim() === '') {
    el.removeAttribute('style');
  }
}
