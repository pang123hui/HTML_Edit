import './styles/tokens.css';
import './styles/editor.css';
import {
  applyElementOffset,
  computeDragDelta,
  deleteElement,
  duplicateElement,
  getElementPath,
  getSelectableParent,
  hideElement,
  moveElementDown,
  moveElementUp,
  readElementOffset,
  resolveElementPath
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
import { HistoryStack } from './core/history.js';
import { createIframeBridge } from './core/iframeBridge.js';
import { serializeCleanBodyHtml, serializeCleanDocument } from './core/serializer.js';
import { navigateSlide } from './core/slideNav.js';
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
const btnModeEdit = document.getElementById('mode-edit');
const btnModePreview = document.getElementById('mode-preview');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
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

const history = new HistoryStack({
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
    startDragSession({
      element: state.selectedEl,
      startHostX: clientX,
      startHostY: clientY,
      immediate: true
    });
  }
});

const breadcrumbView = createBreadcrumbView({
  onSelect: (el) => selectElement(el)
});

const inspectorView = createInspectorView({
  onLiveStyleChange: () => refreshOverlays(),
  onCommitStyleChange: () => commitSnapshot(),
  onSelectParent: () => selectParentElement(),
  onNotify: showToast
});

const pasteModal = createPasteModal({
  onSubmit: (html) => loadHtmlSource(html, { name: 'pasted-page.html', handle: null }),
  onError: (msg) => showToast(msg, 'error')
});

function updateDocumentHeader() {
  docNameEl.textContent = state.fileName || '未加载文档';
  dirtyDotEl.classList.toggle('hidden', !state.isDirty);
  btnBackHome.classList.toggle('hidden', !state.isLoaded);
  btnBackHome.disabled = !state.isLoaded;
  btnPrevPage.disabled = !state.isLoaded;
  btnNextPage.disabled = !state.isLoaded;
  btnExportHtml.disabled = !state.isLoaded;
  const canSaveDirect = Boolean(state.isLoaded && state.fileHandle && supportsFileSystemAccess());
  btnSaveFile.classList.toggle('hidden', !canSaveDirect);
  btnSaveFile.disabled = !canSaveDirect;
}

function captureSnapshot() {
  if (!state.bridge) return null;
  const doc = state.bridge.getDocument();
  const win = state.bridge.getWindow();
  return {
    bodyHtml: serializeCleanBodyHtml(doc),
    bodyStyle: doc.body.getAttribute('style') || '',
    selectionPath: getElementPath(state.selectedEl, doc.body),
    scrollTop: win.scrollY || doc.documentElement.scrollTop || 0,
    scrollLeft: win.scrollX || doc.documentElement.scrollLeft || 0
  };
}

function commitSnapshot() {
  const snapshot = captureSnapshot();
  if (!snapshot) return;
  if (history.push(snapshot)) {
    state.isDirty = true;
    updateDocumentHeader();
  }
}

function restoreSnapshot(snapshot) {
  if (!snapshot || !state.bridge) return;
  state.bridge.commitEditing();
  const doc = state.bridge.getDocument();
  const win = state.bridge.getWindow();

  doc.body.innerHTML = snapshot.bodyHtml;
  if (snapshot.bodyStyle) {
    doc.body.setAttribute('style', snapshot.bodyStyle);
  } else {
    doc.body.removeAttribute('style');
  }

  win.scrollTo(snapshot.scrollLeft, snapshot.scrollTop);
  const restoredEl = resolveElementPath(snapshot.selectionPath, doc.body);
  state.hoveredEl = null;
  state.selectedEl = restoredEl;
  state.bridge.selectElement(restoredEl);
  inspectorView.update(restoredEl, win, doc);
  breadcrumbView.update(restoredEl, doc);
  refreshOverlays();
  state.isDirty = history.index() > 0;
  updateDocumentHeader();
}

function refreshOverlays() {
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
  const current = readElementOffset(state.selectedEl, win);
  applyElementOffset(
    state.selectedEl,
    { x: current.x + dx, y: current.y + dy },
    win
  );
  inspectorView.syncOffsetFields();
  refreshOverlays();
  commitSnapshot();
}

function startDragSession({ element, startHostX, startHostY, immediate = false }) {
  if (!state.bridge || !element || state.currentMode !== 'edit') return;
  const doc = state.bridge.getDocument();
  const win = state.bridge.getWindow();
  const startOffset = readElementOffset(element, win);
  const origStyle = element.getAttribute('style');

  let active = immediate;
  let moved = false;
  let lastDelta = { dx: 0, dy: 0 };

  const activate = () => {
    active = true;
    state.isDragging = true;
    iframe.style.pointerEvents = 'none';
    document.body.classList.add('is-dragging');
    overlayView.setDragFeedback(`X: ${startOffset.x}px, Y: ${startOffset.y}px`);
    refreshOverlays();
  };

  if (immediate) activate();

  const applyDragPoint = (hostX, hostY, shiftKey) => {
    const delta = computeDragDelta({
      startX: startHostX,
      startY: startHostY,
      currentX: hostX,
      currentY: hostY,
      shiftKey
    });
    if (!active && Math.hypot(hostX - startHostX, hostY - startHostY) < 4) return;
    if (!active) activate();
    moved = moved || delta.dx !== 0 || delta.dy !== 0;
    lastDelta = delta;
    const nextX = startOffset.x + delta.dx;
    const nextY = startOffset.y + delta.dy;
    applyElementOffset(element, { x: nextX, y: nextY }, win);
    overlayView.setDragFeedback(`X: ${nextX}px, Y: ${nextY}px`);
    inspectorView.syncOffsetFields();
    refreshOverlays();
  };

  const onHostMove = (e) => applyDragPoint(e.clientX, e.clientY, e.shiftKey);
  const onIframeMove = (e) => {
    const rect = iframe.getBoundingClientRect();
    applyDragPoint(rect.left + e.clientX, rect.top + e.clientY, e.shiftKey);
  };

  const cleanup = () => {
    window.removeEventListener('mousemove', onHostMove, true);
    window.removeEventListener('mouseup', onFinish, true);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('blur', onFinish);
    doc.removeEventListener('mousemove', onIframeMove, true);
    doc.removeEventListener('mouseup', onFinish, true);
    iframe.style.pointerEvents = '';
    document.body.classList.remove('is-dragging');
    state.isDragging = false;
    overlayView.setDragFeedback(null);
  };

  const onCancel = () => {
    cleanup();
    if (origStyle === null) element.removeAttribute('style');
    else element.setAttribute('style', origStyle);
    inspectorView.syncOffsetFields();
    refreshOverlays();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  const onFinish = () => {
    cleanup();
    if (active) {
      state.bridge?.suppressNextClick();
    }
    refreshOverlays();
    inspectorView.syncOffsetFields();
    if (moved && (lastDelta.dx !== 0 || lastDelta.dy !== 0)) {
      commitSnapshot();
    }
  };

  window.addEventListener('mousemove', onHostMove, true);
  window.addEventListener('mouseup', onFinish, true);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', onFinish);
  doc.addEventListener('mousemove', onIframeMove, true);
  doc.addEventListener('mouseup', onFinish, true);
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
  if (!state.isLoaded) return;
  if (
    state.isDirty &&
    !window.confirm('当前文档有未保存的修改，确定返回首页并关闭当前文档吗？')
  ) {
    return;
  }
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
    if (moveElementUp(target)) {
      refreshOverlays();
      commitSnapshot();
    }
    return;
  }
  if (action === 'down') {
    if (moveElementDown(target)) {
      refreshOverlays();
      commitSnapshot();
    }
    return;
  }
  if (action === 'duplicate') {
    const clone = duplicateElement(target);
    if (clone) {
      selectElement(clone);
      commitSnapshot();
      showToast('已复制元素。', 'success');
    }
    return;
  }
  if (action === 'hide') {
    hideElement(target);
    selectElement(null);
    commitSnapshot();
    showToast('已隐藏该元素（可通过撤销恢复）。');
    return;
  }
  if (action === 'delete') {
    deleteElement(target);
    selectElement(null);
    commitSnapshot();
    showToast('已删除元素。');
  }
}

function handleUndo() {
  const snapshot = history.undo();
  if (snapshot) {
    restoreSnapshot(snapshot);
  }
}

function handleRedo() {
  const snapshot = history.redo();
  if (snapshot) {
    restoreSnapshot(snapshot);
  }
}

async function handleSaveDirect() {
  if (!state.bridge || !state.fileHandle) return;
  try {
    state.bridge.commitEditing();
    const html = serializeCleanDocument(state.bridge.getDocument());
    await saveToFileHandle(state.fileHandle, html);
    state.isDirty = false;
    updateDocumentHeader();
    showToast(`已覆盖保存到 ${state.fileName}`, 'success');
  } catch (error) {
    showToast(error.message || '保存原文件失败。', 'error');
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
  if (!file) return;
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
        onContentCommit: () => {
          commitSnapshot();
          refreshOverlays();
        },
        onEditingStateChange: () => refreshOverlays(),
        onLayoutChange: () => refreshOverlays(),
        onDragCandidate: ({ element, clientX, clientY }) => {
          const rect = iframe.getBoundingClientRect();
          startDragSession({
            element,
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

      const initial = captureSnapshot();
      history.reset(initial);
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
  try {
    const result = await openHtmlFile();
    if (result) {
      loadHtmlSource(result.content, { name: result.name, handle: result.handle });
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function isHostInputFocused() {
  const active = document.activeElement;
  return Boolean(
    active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT')
  );
}

// 绑定顶部按钮与空状态按钮
btnBrandHome.addEventListener('click', handleReturnHome);
btnBackHome.addEventListener('click', handleReturnHome);
btnOpenFile.addEventListener('click', handleOpenFileClick);
btnEmptyOpen.addEventListener('click', handleOpenFileClick);
btnPasteHtml.addEventListener('click', () => pasteModal.open());
btnEmptyPaste.addEventListener('click', () => pasteModal.open());

const loadDemo = () => loadHtmlSource(DEMO_HTML, { name: 'html-edit-demo.html', handle: null });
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
btnSaveFile.addEventListener('click', handleSaveDirect);
btnExportHtml.addEventListener('click', handleExportHtml);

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
  if (isHostInputFocused() || !state.isLoaded) return;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) handleRedo();
    else handleUndo();
  } else if (mod && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    handleRedo();
  } else if (mod && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (state.fileHandle && supportsFileSystemAccess()) handleSaveDirect();
    else handleExportHtml();
  } else if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedEl) {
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
