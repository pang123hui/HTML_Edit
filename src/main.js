import './styles/tokens.css';
import './styles/editor.css';
import './styles/inspector.css';
import {
  applyElementOffset,
  deleteElement,
  duplicateElement,
  getSelectableParent,
  insertTextElementAfter,
  moveElementDown,
  moveElementUp,
  readElementOffset
} from './core/domActions.js';
import {
  buildExportFilename,
  downloadHtmlFile,
  isFileDragEvent,
  openHtmlFile,
  readDroppedFile,
  saveToFileHandle,
  supportsFileSystemAccess
} from './core/fileIO.js';
import { applyEditCommand, CommandHistory } from './core/history.js';
import { createIframeBridge } from './core/iframeBridge.js';
import { serializeCleanDocument } from './core/serializer.js';
import { getSlideProgress, navigateSlide } from './core/slideNav.js';
import { startDragSession, startResizeSession } from './core/transformSession.js';
import { DEMO_HTML } from './samples/demoDeck.js';
import { createBreadcrumbView } from './ui/breadcrumbView.js';
import { createInspectorView } from './ui/inspectorView.js';
import { createOverlayView } from './ui/overlayView.js';
import { createPasteModal } from './ui/pasteModal.js';
import { showToast } from './ui/toast.js';

const iframe = document.getElementById('preview-iframe');
const stageWrap = document.getElementById('stage-wrap');
const canvasFrame = document.getElementById('canvas-frame');
const emptyState = document.getElementById('empty-state');
const docNameEl = document.getElementById('doc-name');
const dirtyDotEl = document.getElementById('dirty-dot');
const viewportButtons = Array.from(document.querySelectorAll('.viewport-btn[data-viewport]'));

const btnBrandHome = document.getElementById('btn-brand-home');
const btnBackHome = document.getElementById('btn-back-home');
const btnOpenFile = document.getElementById('btn-open-file');
const btnPasteHtml = document.getElementById('btn-paste-html');
const btnLoadDemo = document.getElementById('btn-load-demo');
const btnEmptyOpen = document.getElementById('btn-empty-open');
const btnEmptyPaste = document.getElementById('btn-empty-paste');
const btnEmptyDemo = document.getElementById('btn-empty-demo');

const btnPrevPage = document.getElementById('btn-prev-page');
const btnNextPage = document.getElementById('btn-next-page');
const slidePageBadge = document.getElementById('slide-page-badge');
const btnModeEdit = document.getElementById('mode-edit');
const btnModePreview = document.getElementById('mode-preview');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnCopyHtml = document.getElementById('btn-copy-html');
const btnSaveFile = document.getElementById('btn-save-file');
const btnExportHtml = document.getElementById('btn-export-html');

const state = {
  bridge: null,
  currentMode: 'edit',
  hoveredEl: null,
  selectedEl: null,
  fileName: null,
  fileHandle: null,
  isLoaded: false,
  isDirty: false,
  isDragging: false
};

const history = new CommandHistory({
  maxDepth: 50,
  onChange: ({ canUndo, canRedo }) => {
    btnUndo.disabled = !canUndo;
    btnRedo.disabled = !canRedo;
  }
});

const overlayView = createOverlayView({
  iframe,
  onAction: handleElementAction,
  onDragHandleMouseDown: ({ clientX, clientY }) => {
    if (!state.selectedEl) return;
    launchDrag(state.selectedEl, { startHostX: clientX, startHostY: clientY, immediate: true });
  },
  onResizeHandleMouseDown: ({ direction, clientX, clientY }) => {
    if (!state.selectedEl) return;
    startResizeSession({
      element: state.selectedEl,
      bridge: state.bridge,
      iframe,
      overlayView,
      inspectorView,
      state,
      direction,
      startHostX: clientX,
      startHostY: clientY,
      onRefreshOverlays: refreshOverlays,
      onCommitEdit: recordEditCommand
    });
  },
  onInlineFormat: (command, value) => {
    state.bridge?.applyInlineFormat(command, value);
    refreshOverlays();
  },
  onInlineFormatStart: () => {
    state.bridge?.saveEditingSelection();
    state.bridge?.setSuppressEditBlur(true);
  },
  onInlineFormatEnd: () => {
    state.bridge?.setSuppressEditBlur(false);
  }
});

const breadcrumbView = createBreadcrumbView({
  onSelect: (el) => selectElement(el)
});

const inspectorView = createInspectorView({
  onLiveStyleChange: () => refreshOverlays(),
  onCommitEdit: (cmd) => recordEditCommand(cmd),
  onSelectParent: () => selectParentElement(),
  onNotify: showToast
});

const pasteModal = createPasteModal({
  onSubmit: (html) => loadHtmlSource(html, { name: 'pasted-page.html', handle: null }),
  onError: (msg) => showToast(msg, 'error')
});

function updateSlideProgress() {
  const progress = state.isLoaded && state.bridge ? getSlideProgress(iframe) : null;
  if (progress) {
    slidePageBadge.textContent = `${progress.current} / ${progress.total}`;
    slidePageBadge.classList.remove('hidden');
  } else {
    slidePageBadge.textContent = '';
    slidePageBadge.classList.add('hidden');
  }
}

function confirmDiscardIfDirty() {
  if (!state.isLoaded || !state.isDirty) return true;
  return window.confirm('当前文档有未保存的修改，确定放弃当前修改并继续吗？');
}

function updateDocumentHeader() {
  docNameEl.textContent = state.fileName || '未加载文档';
  dirtyDotEl.classList.toggle('hidden', !state.isDirty);
  btnBackHome.classList.toggle('hidden', !state.isLoaded);
  btnBackHome.disabled = !state.isLoaded;
  btnPrevPage.disabled = !state.isLoaded;
  btnNextPage.disabled = !state.isLoaded;
  btnCopyHtml.disabled = !state.isLoaded;
  btnExportHtml.disabled = !state.isLoaded;
  const canSaveDirect = Boolean(state.isLoaded && state.fileHandle && supportsFileSystemAccess());
  btnSaveFile.classList.toggle('hidden', !canSaveDirect);
  btnSaveFile.disabled = !canSaveDirect;
  updateSlideProgress();
}

function recordEditCommand(command) {
  if (!command) return;
  if (history.push(command)) {
    state.isDirty = history.isDirty();
    updateDocumentHeader();
  }
}

function applyHistoryStep(direction) {
  if (!state.bridge) return;
  state.bridge.commitEditing();
  const cmd = direction === 'undo' ? history.undo() : history.redo();
  if (!cmd) return;

  const doc = state.bridge.getDocument();
  const win = state.bridge.getWindow();
  const nextSelected = applyEditCommand(cmd, direction);
  const validEl = nextSelected && doc.body.contains(nextSelected) ? nextSelected : null;

  state.hoveredEl = null;
  state.selectedEl = validEl;
  state.bridge.selectElement(validEl);
  inspectorView.update(validEl, win, doc);
  breadcrumbView.update(validEl, doc);
  refreshOverlays();
  state.isDirty = history.isDirty();
  updateDocumentHeader();
}

function refreshOverlays() {
  updateSlideProgress();
  if (!state.bridge) {
    overlayView.clear();
    return;
  }
  const isPreview = state.currentMode === 'preview';
  if (isPreview) {
    overlayView.clear();
    return;
  }
  overlayView.updateHover(state.hoveredEl, state.selectedEl);
  overlayView.updateSelected(state.selectedEl, {
    isEditing: state.bridge.isEditing(),
    isPreview,
    isDragging: state.isDragging
  });
}

function nudgeSelectedElement({ dx, dy }) {
  if (!state.bridge || !state.selectedEl || state.currentMode !== 'edit') return;
  if (state.bridge.isEditing()) return;
  const win = state.bridge.getWindow();
  const beforeValue = state.selectedEl.getAttribute('style');
  const current = readElementOffset(state.selectedEl, win);
  applyElementOffset(
    state.selectedEl,
    { x: current.x + dx, y: current.y + dy },
    win
  );
  const afterValue = state.selectedEl.getAttribute('style');
  inspectorView.syncOffsetFields();
  refreshOverlays();
  if (afterValue !== beforeValue) {
    recordEditCommand({
      type: 'attr',
      element: state.selectedEl,
      attrName: 'style',
      beforeValue,
      afterValue
    });
  }
}

function launchDrag(element, { startHostX, startHostY, immediate = false }) {
  startDragSession({
    element,
    bridge: state.bridge,
    iframe,
    overlayView,
    inspectorView,
    state,
    startHostX,
    startHostY,
    immediate,
    onRefreshOverlays: refreshOverlays,
    onCommitEdit: recordEditCommand
  });
}

function handlePageNavigate(direction, { source = 'button' } = {}) {
  if (!state.bridge || !state.isLoaded) return;
  state.bridge.commitEditing();
  selectElement(null);
  const result = navigateSlide(iframe, direction, {
    passthrough: (fn) => state.bridge.runWithEventPassthrough(fn)
  });
  if (source === 'button' && !result.ok) {
    if (result.boundary === 'start') {
      showToast('已经是第一页了');
    } else if (result.boundary === 'end') {
      showToast('已经是最后一页了');
    } else if (result.method === 'unscrollable') {
      showToast('当前页面为单页，无可翻页内容');
    }
  }
  setTimeout(() => refreshOverlays(), 220);
  setTimeout(() => refreshOverlays(), 520);
}

function handleReturnHome() {
  if (!state.isLoaded || !confirmDiscardIfDirty()) return;
  state.bridge?.destroy();
  state.bridge = null;
  iframe.onload = null;
  iframe.removeAttribute('srcdoc');
  iframe.src = 'about:blank';

  state.selectedEl = null;
  state.hoveredEl = null;
  state.fileName = null;
  state.fileHandle = null;
  state.isLoaded = false;
  state.isDirty = false;
  state.isDragging = false;

  history.clear();
  overlayView.clear();
  inspectorView.update(null, null, null);
  breadcrumbView.update(null, null);
  emptyState.classList.remove('hidden');
  updateDocumentHeader();
}

function setMode(nextMode) {
  state.currentMode = nextMode === 'preview' ? 'preview' : 'edit';
  btnModeEdit.classList.toggle('active', state.currentMode === 'edit');
  btnModePreview.classList.toggle('active', state.currentMode === 'preview');
  if (state.bridge) {
    state.bridge.setMode(state.currentMode);
  }
  refreshOverlays();
}

function selectElement(el) {
  if (!state.bridge) return;
  const doc = state.bridge.getDocument();
  const win = state.bridge.getWindow();
  state.selectedEl = el && doc.body.contains(el) ? el : null;
  state.bridge.selectElement(state.selectedEl);
  inspectorView.update(state.selectedEl, win, doc);
  breadcrumbView.update(state.selectedEl, doc);
  refreshOverlays();
}

function selectParentElement() {
  if (!state.bridge || !state.selectedEl) return;
  const parent = getSelectableParent(state.selectedEl, state.bridge.getDocument());
  if (!parent) return;
  selectElement(parent);
}

function handleElementAction(action) {
  if (!state.bridge || !state.selectedEl) return;
  state.bridge.commitEditing();
  const target = state.selectedEl;

  if (action === 'parent') {
    selectParentElement();
    return;
  }
  if (action === 'up') {
    const parent = target.parentNode;
    const beforeNextSibling = target.nextSibling;
    if (moveElementUp(target)) {
      refreshOverlays();
      if (parent) {
        recordEditCommand({
          type: 'move',
          element: target,
          parent,
          beforeNextSibling,
          afterNextSibling: target.nextSibling
        });
      }
    }
    return;
  }
  if (action === 'down') {
    const parent = target.parentNode;
    const beforeNextSibling = target.nextSibling;
    if (moveElementDown(target)) {
      refreshOverlays();
      if (parent) {
        recordEditCommand({
          type: 'move',
          element: target,
          parent,
          beforeNextSibling,
          afterNextSibling: target.nextSibling
        });
      }
    }
    return;
  }
  if (action === 'duplicate') {
    const clone = duplicateElement(target);
    if (clone) {
      selectElement(clone);
      recordEditCommand({
        type: 'insert',
        element: clone,
        parent: clone.parentNode,
        nextSibling: clone.nextSibling,
        selectOnUndo: target,
        selectOnRedo: clone
      });
      showToast('已复制元素。', 'success');
    }
    return;
  }
  if (action === 'insert-text') {
    const inserted = insertTextElementAfter(target, state.bridge.getDocument());
    if (inserted) {
      selectElement(inserted);
      recordEditCommand({
        type: 'insert',
        element: inserted,
        parent: inserted.parentNode,
        nextSibling: inserted.nextSibling,
        selectOnUndo: target,
        selectOnRedo: inserted
      });
      showToast('已插入新文本块，双击即可改字。', 'success');
    }
    return;
  }
  if (action === 'delete') {
    const parent = target.parentNode;
    const nextSibling = target.nextSibling;
    deleteElement(target);
    selectElement(null);
    if (parent) {
      recordEditCommand({
        type: 'remove',
        element: target,
        parent,
        nextSibling,
        selectOnUndo: target,
        selectOnRedo: null
      });
    }
    showToast('已删除元素。');
  }
}

function handleUndo() {
  applyHistoryStep('undo');
}

function handleRedo() {
  applyHistoryStep('redo');
}

async function handleSaveDirect() {
  if (!state.bridge || !state.fileHandle) return;
  try {
    state.bridge.commitEditing();
    const html = serializeCleanDocument(state.bridge.getDocument());
    await saveToFileHandle(state.fileHandle, html);
    history.markSaved();
    state.isDirty = history.isDirty();
    updateDocumentHeader();
    showToast(`已覆盖保存到 ${state.fileName}`, 'success');
  } catch (error) {
    showToast(error.message || '保存原文件失败。', 'error');
  }
}

async function handleCopyHtml() {
  if (!state.bridge) return;
  try {
    state.bridge.commitEditing();
    const cleanHtml = serializeCleanDocument(state.bridge.getDocument());
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(cleanHtml);
        copied = true;
      } catch {
        // file:// 或受限上下文下自动降级为 execCommand('copy')
      }
    }
    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = cleanHtml;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      ta.remove();
    }
    if (!copied) {
      throw new Error('当前环境禁止访问剪贴板。');
    }
    showToast('已复制纯净单文件 HTML 源码。', 'success');
  } catch (error) {
    showToast(error.message || '复制源码失败。', 'error');
  }
}

function handleExportHtml() {
  if (!state.bridge) return;
  try {
    state.bridge.commitEditing();
    const cleanHtml = serializeCleanDocument(state.bridge.getDocument());
    const outName = buildExportFilename(state.fileName);
    downloadHtmlFile(cleanHtml, outName);
    showToast(`已导出纯净单文件：${outName}`, 'success');
  } catch (error) {
    showToast(error.message || '导出失败。', 'error');
  }
}

function showDropOverlay() {
  stageWrap.classList.add('drag-over');
}

function clearDropOverlay() {
  stageWrap.classList.remove('drag-over');
}

async function importDroppedFile(file) {
  clearDropOverlay();
  if (!file || !confirmDiscardIfDirty()) return;
  try {
    const result = await readDroppedFile(file);
    loadHtmlSource(result.content, { name: result.name, handle: null });
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function loadHtmlSource(html, { name, handle }) {
  clearDropOverlay();
  if (typeof html !== 'string' || !html.trim()) {
    showToast('HTML 内容为空，无法加载。', 'error');
    return;
  }

  if (state.bridge) {
    state.bridge.destroy();
    state.bridge = null;
  }

  overlayView.clear();
  inspectorView.update(null, null, null);
  breadcrumbView.update(null, null);
  emptyState.classList.add('hidden');

  iframe.onload = () => {
    try {
      state.bridge = createIframeBridge(iframe, {
        onHover: (target) => {
          state.hoveredEl = target;
          refreshOverlays();
        },
        onSelect: (target) => {
          state.selectedEl = target;
          const doc = state.bridge.getDocument();
          inspectorView.update(target, state.bridge.getWindow(), doc);
          breadcrumbView.update(target, doc);
          refreshOverlays();
        },
        onContentCommit: ({ element, beforeHtml, afterHtml }) => {
          recordEditCommand({ type: 'html', element, beforeHtml, afterHtml });
          refreshOverlays();
        },
        onEditingStateChange: () => refreshOverlays(),
        onLayoutChange: () => refreshOverlays(),
        onDragCandidate: ({ element, clientX, clientY }) => {
          const rect = iframe.getBoundingClientRect();
          launchDrag(element, {
            startHostX: rect.left + clientX,
            startHostY: rect.top + clientY,
            immediate: false
          });
        },
        onNudge: (delta) => nudgeSelectedElement(delta),
        onWheelNavigate: (dir) => handlePageNavigate(dir, { source: 'wheel' }),
        onExternalFileDragEnter: showDropOverlay,
        onExternalFileDrop: (file) => importDroppedFile(file),
        onShortcut: (cmd) => {
          if (cmd === 'undo') handleUndo();
          else if (cmd === 'redo') handleRedo();
          else if (cmd === 'delete') handleElementAction('delete');
          else if (cmd === 'save') {
            if (state.fileHandle && supportsFileSystemAccess()) handleSaveDirect();
            else handleExportHtml();
          }
        }
      });

      state.selectedEl = null;
      state.hoveredEl = null;
      state.fileName = name || 'untitled.html';
      state.fileHandle = handle || null;
      state.isLoaded = true;
      state.isDirty = false;
      setMode('edit');

      history.clear();
      breadcrumbView.update(null, state.bridge.getDocument());
      updateDocumentHeader();
      showToast(`已加载 ${state.fileName}`, 'success');
    } catch (error) {
      showToast(error.message || '加载沙盒失败。', 'error');
    }
  };

  iframe.removeAttribute('src');
  iframe.srcdoc = html;
}

async function handleOpenFileClick() {
  if (!confirmDiscardIfDirty()) return;
  try {
    const result = await openHtmlFile();
    if (result) {
      loadHtmlSource(result.content, { name: result.name, handle: result.handle });
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}

const FREE_TEXT_INPUT_TYPES = new Set(['text', 'search', 'url', 'email', 'password']);

function isHostInputFocused() {
  const active = document.activeElement;
  return Boolean(
    active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT')
  );
}

function isFreeTextInputFocused() {
  const active = document.activeElement;
  if (!active || active.readOnly) return false;
  if (active.tagName === 'TEXTAREA') return true;
  if (active.tagName !== 'INPUT') return false;
  return FREE_TEXT_INPUT_TYPES.has((active.type || 'text').toLowerCase());
}

// 绑定顶部按钮与空状态按钮
btnBrandHome.addEventListener('click', handleReturnHome);
btnBackHome.addEventListener('click', handleReturnHome);
btnOpenFile.addEventListener('click', handleOpenFileClick);
btnEmptyOpen.addEventListener('click', handleOpenFileClick);
btnPasteHtml.addEventListener('click', () => {
  if (confirmDiscardIfDirty()) pasteModal.open();
});
btnEmptyPaste.addEventListener('click', () => pasteModal.open());

const loadDemo = () => {
  if (!confirmDiscardIfDirty()) return;
  loadHtmlSource(DEMO_HTML, { name: 'html-edit-demo.html', handle: null });
};
btnLoadDemo.addEventListener('click', loadDemo);
btnEmptyDemo.addEventListener('click', loadDemo);

btnPrevPage.addEventListener('click', () => handlePageNavigate('prev'));
btnNextPage.addEventListener('click', () => handlePageNavigate('next'));
btnModeEdit.addEventListener('click', () => setMode('edit'));
btnModePreview.addEventListener('click', () => setMode('preview'));
for (const btn of viewportButtons) {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.viewport || 'full';
    canvasFrame.dataset.viewport = preset;
    for (const item of viewportButtons) {
      item.classList.toggle('active', item === btn);
    }
    refreshOverlays();
  });
}
canvasFrame.addEventListener('transitionend', refreshOverlays);
btnUndo.addEventListener('click', handleUndo);
btnRedo.addEventListener('click', handleRedo);
btnCopyHtml.addEventListener('click', handleCopyHtml);
btnSaveFile.addEventListener('click', handleSaveDirect);
btnExportHtml.addEventListener('click', handleExportHtml);

window.addEventListener('beforeunload', (event) => {
  if (state.isLoaded && state.isDirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});

// 宿主窗口统一拖拽上传支持（覆盖 iframe 与非画布区域并防遮罩卡死）
window.addEventListener('dragenter', (event) => {
  if (!isFileDragEvent(event)) return;
  event.preventDefault();
  showDropOverlay();
});

window.addEventListener('dragover', (event) => {
  if (!isFileDragEvent(event)) return;
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy';
  }
  showDropOverlay();
});

window.addEventListener('dragleave', (event) => {
  const outOfWindow =
    event.clientX <= 0 ||
    event.clientY <= 0 ||
    event.clientX >= window.innerWidth ||
    event.clientY >= window.innerHeight;
  if (!event.relatedTarget || outOfWindow) {
    clearDropOverlay();
  }
});

window.addEventListener('drop', (event) => {
  clearDropOverlay();
  if (!isFileDragEvent(event)) return;
  event.preventDefault();
  const file = event.dataTransfer?.files?.[0];
  importDroppedFile(file);
});

window.addEventListener('dragend', clearDropOverlay);
window.addEventListener('blur', clearDropOverlay);
window.addEventListener('pointerdown', clearDropOverlay, true);
document.addEventListener('visibilitychange', clearDropOverlay);

// 宿主全局快捷键
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && stageWrap.classList.contains('drag-over')) {
    clearDropOverlay();
    return;
  }
  if (!state.isLoaded) return;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && !isFreeTextInputFocused()) {
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (isHostInputFocused()) {
        document.activeElement?.blur?.();
      }
      if (key === 'y' || event.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if (key === 's') {
      event.preventDefault();
      if (state.fileHandle && supportsFileSystemAccess()) handleSaveDirect();
      else handleExportHtml();
      return;
    }
  }
  if (isHostInputFocused()) return;
  if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedEl) {
    if (state.currentMode === 'edit' && !state.bridge?.isEditing()) {
      event.preventDefault();
      handleElementAction('delete');
    }
  } else if (event.key === 'Escape' && state.selectedEl) {
    selectElement(null);
  } else if (
    state.currentMode === 'edit' &&
    state.selectedEl &&
    !state.bridge?.isEditing() &&
    !mod &&
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)
  ) {
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const deltaMap = {
      ArrowUp: { dx: 0, dy: -step },
      ArrowDown: { dx: 0, dy: step },
      ArrowLeft: { dx: -step, dy: 0 },
      ArrowRight: { dx: step, dy: 0 }
    };
    nudgeSelectedElement(deltaMap[event.key]);
  }
});

// 监听舞台尺寸变化重绘覆盖层
const resizeObserver = new ResizeObserver(() => refreshOverlays());
resizeObserver.observe(stageWrap);
window.addEventListener('resize', refreshOverlays);
breadcrumbView.update(null, null);
updateDocumentHeader();
