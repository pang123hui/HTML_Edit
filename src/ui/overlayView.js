import {
  canMoveDown,
  canMoveUp,
  formatElementLabel,
  getSelectableParent
} from '../core/domActions.js';
import {
  computeElementOverlayRect,
  computeToolbarPosition
} from '../core/overlayPosition.js';

function applyRect(el, rect) {
  el.style.left = `${rect.left}px`;
  el.style.top = `${rect.top}px`;
  el.style.width = `${rect.width}px`;
  el.style.height = `${rect.height}px`;
}

/**
 * 创建画布覆盖层视图，管理悬停框、选中框与悬浮操作栏的位置及可用状态。
 * @param {object} options
 * @param {HTMLIFrameElement} options.iframe
 * @param {(action: string) => void} options.onAction
 * @param {((coords: { clientX: number, clientY: number }) => void)} [options.onDragHandleMouseDown]
 * @param {((info: { direction: string, clientX: number, clientY: number }) => void)} [options.onResizeHandleMouseDown]
 */
export function createOverlayView({
  iframe,
  onAction,
  onDragHandleMouseDown,
  onResizeHandleMouseDown
}) {
  const layer = document.getElementById('overlay-layer');
  const hoverBox = document.getElementById('hover-box');
  const hoverTag = document.getElementById('hover-tag');
  const selectedBox = document.getElementById('selected-box');
  const selectedTag = document.getElementById('selected-tag');
  const dragCoordBadge = document.getElementById('drag-coord-badge');
  const toolbar = document.getElementById('floating-toolbar');

  const btnDrag = toolbar.querySelector('[data-action="drag"]');
  const btnParent = toolbar.querySelector('[data-action="parent"]');
  const btnUp = toolbar.querySelector('[data-action="up"]');
  const btnDown = toolbar.querySelector('[data-action="down"]');

  btnDrag?.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    onDragHandleMouseDown?.({ clientX: event.clientX, clientY: event.clientY });
  });

  selectedBox.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const handle = event.target.closest('.resize-handle[data-resize]');
    if (!handle) return;
    event.preventDefault();
    event.stopPropagation();
    onResizeHandleMouseDown?.({
      direction: handle.dataset.resize,
      clientX: event.clientX,
      clientY: event.clientY
    });
  });

  toolbar.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled || button.dataset.action === 'drag') return;
    onAction(button.dataset.action);
  });

  function getIframeMetrics() {
    const doc = iframe.contentDocument;
    if (!doc) return null;
    const iframeRect = iframe.getBoundingClientRect();
    const layerRect = layer.getBoundingClientRect();
    return {
      doc,
      iframeRect,
      layerRect,
      iframeViewport: {
        width: iframe.clientWidth,
        height: iframe.clientHeight
      }
    };
  }

  function updateHover(el, selectedEl) {
    if (!el || el === selectedEl || !el.isConnected) {
      hoverBox.classList.add('box-hidden');
      return;
    }
    const metrics = getIframeMetrics();
    if (!metrics) {
      hoverBox.classList.add('box-hidden');
      return;
    }
    const rect = computeElementOverlayRect({
      elementRect: el.getBoundingClientRect(),
      iframeRect: metrics.iframeRect,
      layerRect: metrics.layerRect,
      iframeViewport: metrics.iframeViewport
    });
    if (!rect.visible) {
      hoverBox.classList.add('box-hidden');
      return;
    }
    applyRect(hoverBox, rect);
    hoverTag.textContent = formatElementLabel(el);
    hoverBox.classList.remove('box-hidden');
  }

  function updateSelected(el, { isEditing = false, isPreview = false, isDragging = false } = {}) {
    if (!el || !el.isConnected || isPreview) {
      selectedBox.classList.add('box-hidden');
      toolbar.classList.add('box-hidden');
      return;
    }
    const metrics = getIframeMetrics();
    if (!metrics) {
      selectedBox.classList.add('box-hidden');
      toolbar.classList.add('box-hidden');
      return;
    }

    const rect = computeElementOverlayRect({
      elementRect: el.getBoundingClientRect(),
      iframeRect: metrics.iframeRect,
      layerRect: metrics.layerRect,
      iframeViewport: metrics.iframeViewport
    });

    if (!rect.visible) {
      selectedBox.classList.add('box-hidden');
      toolbar.classList.add('box-hidden');
      return;
    }

    applyRect(selectedBox, rect);
    selectedTag.textContent = formatElementLabel(el);
    selectedBox.classList.toggle('is-editing', isEditing);
    selectedBox.classList.remove('box-hidden');

    if (isEditing || isDragging) {
      toolbar.classList.add('box-hidden');
      if (isDragging) {
        selectedTag.classList.add('tag-bottom');
      }
      return;
    }

    btnParent.disabled = !getSelectableParent(el, metrics.doc);
    btnUp.disabled = !canMoveUp(el);
    btnDown.disabled = !canMoveDown(el);

    toolbar.classList.remove('box-hidden');
    const toolbarRect = toolbar.getBoundingClientRect();
    const pos = computeToolbarPosition({
      targetRect: rect,
      toolbarSize: {
        width: toolbarRect.width || 300,
        height: toolbarRect.height || 34
      },
      layerSize: {
        width: metrics.layerRect.width,
        height: metrics.layerRect.height
      }
    });
    toolbar.style.left = `${pos.left}px`;
    toolbar.style.top = `${pos.top}px`;
    selectedTag.classList.toggle('tag-bottom', pos.placement === 'top');
  }

  function setDragFeedback(text) {
    if (!text) {
      dragCoordBadge.classList.add('hidden');
      dragCoordBadge.textContent = '';
      return;
    }
    dragCoordBadge.textContent = text;
    dragCoordBadge.classList.remove('hidden');
  }

  function clear() {
    hoverBox.classList.add('box-hidden');
    selectedBox.classList.add('box-hidden');
    toolbar.classList.add('box-hidden');
    setDragFeedback(null);
  }

  return { updateHover, updateSelected, setDragFeedback, clear };
}
