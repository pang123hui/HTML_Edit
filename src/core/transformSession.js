import {
  applyElementOffset,
  applyElementSize,
  computeDragDelta,
  computeResizeRect,
  readElementOffset,
  readElementScale,
  readElementSize
} from './domActions.js';

function attachPointerSession({
  iframe,
  doc,
  onMove,
  onCancel,
  onFinish
}) {
  const onHostMove = (e) => onMove(e.clientX, e.clientY, e.shiftKey);
  const onIframeMove = (e) => {
    const rect = iframe.getBoundingClientRect();
    onMove(rect.left + e.clientX, rect.top + e.clientY, e.shiftKey);
  };

  const cleanup = () => {
    window.removeEventListener('mousemove', onHostMove, true);
    window.removeEventListener('mouseup', handleFinish, true);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('blur', handleFinish);
    doc.removeEventListener('mousemove', onIframeMove, true);
    doc.removeEventListener('mouseup', handleFinish, true);
    iframe.style.pointerEvents = '';
    document.body.classList.remove('is-dragging');
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cleanup();
      onCancel();
    }
  };

  const handleFinish = () => {
    cleanup();
    onFinish();
  };

  window.addEventListener('mousemove', onHostMove, true);
  window.addEventListener('mouseup', handleFinish, true);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', handleFinish);
  doc.addEventListener('mousemove', onIframeMove, true);
  doc.addEventListener('mouseup', handleFinish, true);
}

/**
 * 启动元素拖拽偏移交互会话。
 */
export function startDragSession({
  element,
  bridge,
  iframe,
  overlayView,
  inspectorView,
  state,
  startHostX,
  startHostY,
  immediate = false,
  onRefreshOverlays,
  onCommitEdit
}) {
  if (!bridge || !element || state.currentMode !== 'edit') return;
  const doc = bridge.getDocument();
  const win = bridge.getWindow();
  const startOffset = readElementOffset(element, win);
  const { scaleX, scaleY } = readElementScale(element);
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
    onRefreshOverlays();
  };

  if (immediate) activate();

  attachPointerSession({
    iframe,
    doc,
    onMove: (hostX, hostY, shiftKey) => {
      const delta = computeDragDelta({
        startX: 0,
        startY: 0,
        currentX: (hostX - startHostX) / scaleX,
        currentY: (hostY - startHostY) / scaleY,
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
      onRefreshOverlays();
    },
    onCancel: () => {
      state.isDragging = false;
      overlayView.setDragFeedback(null);
      if (origStyle === null) element.removeAttribute('style');
      else element.setAttribute('style', origStyle);
      inspectorView.syncOffsetFields();
      onRefreshOverlays();
    },
    onFinish: () => {
      state.isDragging = false;
      overlayView.setDragFeedback(null);
      if (active) bridge.suppressNextClick();
      onRefreshOverlays();
      inspectorView.syncOffsetFields();
      if (moved && (lastDelta.dx !== 0 || lastDelta.dy !== 0)) {
        const afterValue = element.getAttribute('style');
        if (afterValue !== origStyle) {
          onCommitEdit({ type: 'attr', element, attrName: 'style', beforeValue: origStyle, afterValue });
        }
      }
    }
  });
}

/**
 * 启动元素边缘/角点尺寸缩放交互会话。
 */
export function startResizeSession({
  element,
  bridge,
  iframe,
  overlayView,
  inspectorView,
  state,
  direction,
  startHostX,
  startHostY,
  onRefreshOverlays,
  onCommitEdit
}) {
  if (!bridge || !element || !direction || state.currentMode !== 'edit') return;
  const doc = bridge.getDocument();
  const win = bridge.getWindow();
  const origStyle = element.getAttribute('style');
  const startSize = readElementSize(element, win);
  const startOffset = readElementOffset(element, win);
  const { scaleX, scaleY } = readElementScale(element);

  let moved = false;

  state.isDragging = true;
  iframe.style.pointerEvents = 'none';
  document.body.classList.add('is-dragging');
  overlayView.setDragFeedback(`W: ${startSize.width} × H: ${startSize.height}px`);
  onRefreshOverlays();

  attachPointerSession({
    iframe,
    doc,
    onMove: (hostX, hostY, shiftKey) => {
      const rawDx = hostX - startHostX;
      const rawDy = hostY - startHostY;
      if (!moved && Math.hypot(rawDx, rawDy) < 2) return;
      moved = true;
      const dx = Math.round(rawDx / scaleX);
      const dy = Math.round(rawDy / scaleY);

      const res = computeResizeRect({
        startWidth: startSize.width,
        startHeight: startSize.height,
        startX: startOffset.x,
        startY: startOffset.y,
        dx,
        dy,
        direction,
        lockAspect: shiftKey
      });

      applyElementSize(
        element,
        {
          width: res.changeWidth ? res.width : undefined,
          height: res.changeHeight ? res.height : undefined
        },
        win
      );
      if (res.changeX || res.changeY) {
        applyElementOffset(
          element,
          {
            x: res.changeX ? res.offsetX : startOffset.x,
            y: res.changeY ? res.offsetY : startOffset.y
          },
          win
        );
      }

      const label =
        res.changeWidth && res.changeHeight
          ? `W: ${res.width} × H: ${res.height}px`
          : res.changeWidth
            ? `W: ${res.width}px`
            : `H: ${res.height}px`;
      overlayView.setDragFeedback(label);
      inspectorView.syncSizeFields?.();
      inspectorView.syncOffsetFields?.();
      onRefreshOverlays();
    },
    onCancel: () => {
      state.isDragging = false;
      overlayView.setDragFeedback(null);
      if (origStyle === null) element.removeAttribute('style');
      else element.setAttribute('style', origStyle);
      inspectorView.syncSizeFields?.();
      inspectorView.syncOffsetFields?.();
      onRefreshOverlays();
    },
    onFinish: () => {
      state.isDragging = false;
      overlayView.setDragFeedback(null);
      bridge.suppressNextClick();
      onRefreshOverlays();
      inspectorView.syncSizeFields?.();
      inspectorView.syncOffsetFields?.();
      if (moved) {
        const afterValue = element.getAttribute('style');
        if (afterValue !== origStyle) {
          onCommitEdit({ type: 'attr', element, attrName: 'style', beforeValue: origStyle, afterValue });
        }
      }
    }
  });
}
