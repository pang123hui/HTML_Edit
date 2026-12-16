import { isEditableTextElement, isInternalNode } from './domActions.js';
import { isFileDragEvent } from './fileIO.js';
import {
  CLASS_PREFIX,
  EDITING_ATTR,
  INTERNAL_ATTR,
  ORIG_CE_ATTR
} from './serializer.js';
import {
  canNativeScrollInDirection,
  captureNavigationSignature,
  findSlideElements,
  isPaginatedDeck
} from './slideNav.js';

const SELECTED_CLASS = `${CLASS_PREFIX}selected`;
const EDIT_MODE_CLASS = `${CLASS_PREFIX}edit-mode`;
const WHEEL_COOLDOWN_MS = 320;

const INJECTED_STYLE = `
  body.${EDIT_MODE_CLASS} * {
    cursor: default;
  }
  body.${EDIT_MODE_CLASS} .${SELECTED_CLASS}:not([${EDITING_ATTR}="true"]) {
    cursor: move;
  }
  [${EDITING_ATTR}="true"] {
    outline: 2px solid #1F5EFF !important;
    outline-offset: 2px !important;
    cursor: text !important;
  }
`;

/**
 * 向用户 HTML 所在的同源 iframe 注入交互桥接器，实现点选、悬停、双击改字与布局同步。
 * @param {HTMLIFrameElement} iframe
 * @param {object} handlers
 */
export function createIframeBridge(iframe, handlers) {
  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win || !doc.body) {
    throw new Error('无法初始化预览沙盒：iframe 文档未就绪或跨域受限。');
  }

  let mode = 'edit';
  let selectedEl = null;
  let editingEl = null;
  let beforeEditHtml = '';
  let hoverRafId = 0;
  let pendingHoverTarget = null;
  let styleEl = null;
  let suppressClickOnce = false;
  let passthroughEvents = false;
  let lastWheelNavAt = 0;
  let wheelPreState = null;
  let suppressEditBlur = false;
  let savedEditRange = null;

  function injectEditorStyle() {
    styleEl = doc.createElement('style');
    styleEl.setAttribute(INTERNAL_ATTR, 'true');
    styleEl.textContent = INJECTED_STYLE;
    (doc.head || doc.documentElement).appendChild(styleEl);
    doc.body.classList.add(EDIT_MODE_CLASS);
  }

  function clearSelectedClass() {
    const prevList = doc.querySelectorAll(`.${SELECTED_CLASS}`);
    for (const node of prevList) {
      node.classList.remove(SELECTED_CLASS);
    }
  }

  function setSelectedElement(el) {
    clearSelectedClass();
    selectedEl = el && doc.body.contains(el) ? el : null;
    if (selectedEl) {
      selectedEl.classList.add(SELECTED_CLASS);
    }
  }

  function stopEditing(commit = true) {
    if (!editingEl) return;
    const activeEl = editingEl;
    editingEl = null;

    if (activeEl.hasAttribute(ORIG_CE_ATTR)) {
      const orig = activeEl.getAttribute(ORIG_CE_ATTR);
      activeEl.setAttribute('contenteditable', orig);
      activeEl.removeAttribute(ORIG_CE_ATTR);
    } else {
      activeEl.removeAttribute('contenteditable');
    }
    activeEl.removeAttribute(EDITING_ATTR);
    activeEl.removeEventListener('blur', handleEditBlur);
    activeEl.removeEventListener('paste', handleEditPaste);

    const prevHtml = beforeEditHtml;
    const changed = activeEl.innerHTML !== prevHtml;
    beforeEditHtml = '';
    savedEditRange = null;
    suppressEditBlur = false;
    if (commit && changed) {
      handlers.onContentCommit?.({
        element: activeEl,
        beforeHtml: prevHtml,
        afterHtml: activeEl.innerHTML
      });
    }
    handlers.onEditingStateChange?.(null);
  }

  function startEditing(el) {
    if (!isEditableTextElement(el)) return;
    if (editingEl === el) return;
    stopEditing(true);

    if (el.hasAttribute('contenteditable')) {
      el.setAttribute(ORIG_CE_ATTR, el.getAttribute('contenteditable') || '');
    }
    el.setAttribute('contenteditable', 'true');
    el.setAttribute(EDITING_ATTR, 'true');
    beforeEditHtml = el.innerHTML;
    editingEl = el;

    el.addEventListener('blur', handleEditBlur);
    el.addEventListener('paste', handleEditPaste);
    el.focus();
    handlers.onEditingStateChange?.(el);
    handlers.onLayoutChange?.();
  }

  function handleEditBlur() {
    if (suppressEditBlur) return;
    stopEditing(true);
  }

  function saveEditingSelection() {
    if (!editingEl) {
      savedEditRange = null;
      return;
    }
    const sel = doc.getSelection();
    savedEditRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : null;
  }

  function applyInlineFormat(command, value = null) {
    if (!editingEl) return false;
    editingEl.focus();
    if (savedEditRange) {
      const sel = doc.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(savedEditRange);
    }
    if (command === 'foreColor') {
      doc.execCommand('styleWithCSS', false, true);
    }
    const ok = doc.execCommand(command, false, value);
    saveEditingSelection();
    handlers.onLayoutChange?.();
    return ok;
  }

  function handleEditPaste(event) {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') || '';
    const selection = doc.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const textNode = doc.createTextNode(text);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    handlers.onLayoutChange?.();
  }

  function resolveEventTarget(rawTarget) {
    if (!rawTarget) return null;
    const el = rawTarget.nodeType === 1 ? rawTarget : rawTarget.parentElement;
    if (!el || el === doc.documentElement || el === doc.body || isInternalNode(el)) {
      return null;
    }
    return el;
  }

  function handleMouseMove(event) {
    if (mode !== 'edit') return;
    pendingHoverTarget = resolveEventTarget(event.target);
    if (hoverRafId) return;
    hoverRafId = win.requestAnimationFrame(() => {
      hoverRafId = 0;
      const target =
        editingEl && pendingHoverTarget && editingEl.contains(pendingHoverTarget)
          ? null
          : pendingHoverTarget;
      handlers.onHover?.(target);
    });
  }

  function handleMouseLeave() {
    if (hoverRafId) {
      win.cancelAnimationFrame(hoverRafId);
      hoverRafId = 0;
    }
    handlers.onHover?.(null);
  }

  function handleMouseDown(event) {
    if (mode !== 'edit' || event.button !== 0 || editingEl || !selectedEl) return;
    const target = resolveEventTarget(event.target);
    if (!target) return;
    if (target === selectedEl || selectedEl.contains(target)) {
      handlers.onDragCandidate?.({
        element: selectedEl,
        clientX: event.clientX,
        clientY: event.clientY,
        originalEvent: event
      });
    }
  }

  function handleClick(event) {
    if (passthroughEvents || mode !== 'edit') return;
    if (suppressClickOnce) {
      suppressClickOnce = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const target = resolveEventTarget(event.target);
    if (editingEl && (event.target === editingEl || editingEl.contains(event.target))) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    stopEditing(true);

    if (!target) {
      setSelectedElement(null);
      handlers.onSelect?.(null);
      return;
    }

    setSelectedElement(target);
    handlers.onSelect?.(target);
  }

  function handleDblClick(event) {
    if (mode !== 'edit') return;
    const target = resolveEventTarget(event.target);
    if (!target) return;

    event.preventDefault();
    event.stopPropagation();
    setSelectedElement(target);
    handlers.onSelect?.(target);
    startEditing(target);
  }

  function handleInput() {
    if (editingEl) {
      handlers.onLayoutChange?.();
    }
  }

  function handleScrollOrResize() {
    handlers.onLayoutChange?.();
  }

  function handleWheelCapture(event) {
    if (!handlers.onWheelNavigate || event.ctrlKey || event.metaKey || editingEl) {
      wheelPreState = null;
      return;
    }
    if (canNativeScrollInDirection(event.target, doc, win, event.deltaX, event.deltaY)) {
      wheelPreState = { nativeScrollable: true };
      return;
    }
    const slides = findSlideElements(doc);
    wheelPreState = {
      nativeScrollable: false,
      slides,
      beforeSig: captureNavigationSignature(doc, win, slides)
    };
  }

  function handleWheelBubble(event) {
    const pre = wheelPreState;
    wheelPreState = null;
    if (
      !handlers.onWheelNavigate ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      editingEl
    ) {
      return;
    }
    if (pre?.nativeScrollable) return;

    const primaryDelta =
      Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(primaryDelta) < 4) return;

    const slides = pre?.slides || findSlideElements(doc);
    if (pre && captureNavigationSignature(doc, win, slides) !== pre.beforeSig) {
      return;
    }
    if (!isPaginatedDeck(doc, win, slides)) return;

    event.preventDefault();
    const now = Date.now();
    if (now - lastWheelNavAt < WHEEL_COOLDOWN_MS) return;
    lastWheelNavAt = now;
    handlers.onWheelNavigate(primaryDelta > 0 ? 'next' : 'prev');
  }

  function handleDragEnterOrOver(event) {
    if (!isFileDragEvent(event)) return;
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    handlers.onExternalFileDragEnter?.();
  }

  function handleDrop(event) {
    if (!isFileDragEvent(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const file = event.dataTransfer?.files?.[0] || null;
    handlers.onExternalFileDrop?.(file);
  }

  function handleKeyDown(event) {
    if (passthroughEvents) return;
    const mod = event.ctrlKey || event.metaKey;
    if (editingEl) {
      if (event.key === 'Escape') {
        event.preventDefault();
        stopEditing(true);
      }
      return;
    }

    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      handlers.onShortcut?.(event.shiftKey ? 'redo' : 'undo');
    } else if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      handlers.onShortcut?.('redo');
    } else if (mod && event.key.toLowerCase() === 's') {
      event.preventDefault();
      handlers.onShortcut?.('save');
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && mode === 'edit') {
      if (selectedEl) {
        event.preventDefault();
        handlers.onShortcut?.('delete');
      }
    } else if (event.key === 'Escape' && mode === 'edit') {
      setSelectedElement(null);
      handlers.onSelect?.(null);
    } else if (
      mode === 'edit' &&
      selectedEl &&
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
      handlers.onNudge?.(deltaMap[event.key]);
    }
  }

  function setMode(nextMode) {
    mode = nextMode === 'preview' ? 'preview' : 'edit';
    if (mode === 'preview') {
      stopEditing(true);
      doc.body.classList.remove(EDIT_MODE_CLASS);
      handlers.onHover?.(null);
    } else {
      doc.body.classList.add(EDIT_MODE_CLASS);
    }
    handlers.onLayoutChange?.();
  }

  function destroy() {
    stopEditing(false);
    if (hoverRafId) {
      win.cancelAnimationFrame(hoverRafId);
      hoverRafId = 0;
    }
    doc.removeEventListener('mousemove', handleMouseMove, true);
    doc.removeEventListener('mouseleave', handleMouseLeave, true);
    doc.removeEventListener('mousedown', handleMouseDown, true);
    doc.removeEventListener('click', handleClick, true);
    doc.removeEventListener('dblclick', handleDblClick, true);
    doc.removeEventListener('input', handleInput, true);
    doc.removeEventListener('scroll', handleScrollOrResize, true);
    doc.removeEventListener('wheel', handleWheelCapture, true);
    doc.removeEventListener('dragenter', handleDragEnterOrOver, true);
    doc.removeEventListener('dragover', handleDragEnterOrOver, true);
    doc.removeEventListener('drop', handleDrop, true);
    doc.removeEventListener('keydown', handleKeyDown, true);
    win.removeEventListener('scroll', handleScrollOrResize);
    win.removeEventListener('wheel', handleWheelBubble);
    win.removeEventListener('resize', handleScrollOrResize);
    styleEl?.remove();
    doc.body?.classList.remove(EDIT_MODE_CLASS);
    clearSelectedClass();
  }

  injectEditorStyle();
  doc.addEventListener('mousemove', handleMouseMove, true);
  doc.addEventListener('mouseleave', handleMouseLeave, true);
  doc.addEventListener('mousedown', handleMouseDown, true);
  doc.addEventListener('click', handleClick, true);
  doc.addEventListener('dblclick', handleDblClick, true);
  doc.addEventListener('input', handleInput, true);
  doc.addEventListener('scroll', handleScrollOrResize, true);
  doc.addEventListener('wheel', handleWheelCapture, { capture: true, passive: true });
  doc.addEventListener('dragenter', handleDragEnterOrOver, true);
  doc.addEventListener('dragover', handleDragEnterOrOver, true);
  doc.addEventListener('drop', handleDrop, true);
  doc.addEventListener('keydown', handleKeyDown, true);
  win.addEventListener('scroll', handleScrollOrResize);
  win.addEventListener('wheel', handleWheelBubble, { passive: false });
  win.addEventListener('resize', handleScrollOrResize);

  const runWithEventPassthrough = (fn) => {
    passthroughEvents = true;
    try {
      fn();
    } finally {
      passthroughEvents = false;
    }
  };

  return {
    getDocument: () => doc,
    getWindow: () => win,
    getSelectedElement: () => selectedEl,
    selectElement: setSelectedElement,
    isEditing: () => Boolean(editingEl),
    commitEditing: () => stopEditing(true),
    setSuppressEditBlur: (flag) => {
      suppressEditBlur = Boolean(flag);
    },
    saveEditingSelection,
    applyInlineFormat,
    suppressNextClick: () => {
      suppressClickOnce = true;
      setTimeout(() => {
        suppressClickOnce = false;
      }, 80);
    },
    runWithEventPassthrough,
    runWithKeyboardPassthrough: runWithEventPassthrough,
    setMode,
    destroy
  };
}
