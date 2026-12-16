import { describe, expect, it, vi } from 'vitest';
import { createIframeBridge } from '../src/core/iframeBridge.js';

function createBridgeFixture(html, { styleMapFactory = null, rootScrollHeight = 800 } = {}) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const winListeners = new Map();
  const styleMap = styleMapFactory ? styleMapFactory(doc) : new Map();

  Object.defineProperty(doc.documentElement, 'clientHeight', { value: 800, configurable: true });
  Object.defineProperty(doc.documentElement, 'scrollHeight', {
    value: rootScrollHeight,
    configurable: true
  });

  const win = {
    innerHeight: 800,
    innerWidth: 1200,
    scrollX: 0,
    scrollY: 0,
    location: { hash: '' },
    KeyboardEvent: window.KeyboardEvent,
    requestAnimationFrame: vi.fn(() => 1),
    cancelAnimationFrame: vi.fn(),
    getComputedStyle: (el) =>
      styleMap.get(el) || { overflowY: 'visible', overflowX: 'visible', display: 'block', opacity: '1' },
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener: (type, fn) => {
      const list = winListeners.get(type) || [];
      winListeners.set(
        type,
        list.filter((item) => item !== fn)
      );
    },
    dispatchEvent: (evt) => {
      const list = winListeners.get(evt.type) || [];
      for (const fn of list) fn(evt);
      return !evt.defaultPrevented;
    }
  };

  const iframe = { contentDocument: doc, contentWindow: win };
  return { iframe, doc, win };
}

function dispatchWheel(doc, win, target, { deltaY = 120, deltaX = 0, ctrlKey = false } = {}) {
  const evt = new window.WheelEvent('wheel', {
    deltaY,
    deltaX,
    ctrlKey,
    bubbles: true,
    cancelable: true
  });
  target.dispatchEvent(evt);
  win.dispatchEvent(evt);
  return evt;
}

describe('iframeBridge', () => {
  it('triggers onWheelNavigate on paginated decks and enforces 320ms cooldown', () => {
    vi.useFakeTimers();
    try {
      const { iframe, doc, win } = createBridgeFixture(
        '<body><section id="s1">1</section><section id="s2">2</section></body>',
        {
          styleMapFactory: (d) =>
            new Map([
              [d.documentElement, { overflowY: 'hidden', overflowX: 'hidden' }],
              [d.body, { overflowY: 'hidden', overflowX: 'hidden' }]
            ])
        }
      );

      const onWheelNavigate = vi.fn();
      const bridge = createIframeBridge(iframe, { onWheelNavigate });

      const evt1 = dispatchWheel(doc, win, doc.getElementById('s1'), { deltaY: 120 });
      expect(evt1.defaultPrevented).toBe(true);
      expect(onWheelNavigate).toHaveBeenCalledTimes(1);
      expect(onWheelNavigate).toHaveBeenLastCalledWith('next');

      // 冷却窗口内不连续翻页
      vi.advanceTimersByTime(150);
      dispatchWheel(doc, win, doc.getElementById('s1'), { deltaY: 120 });
      expect(onWheelNavigate).toHaveBeenCalledTimes(1);

      // 超过 320ms 后可继续向回翻页
      vi.advanceTimersByTime(200);
      dispatchWheel(doc, win, doc.getElementById('s1'), { deltaY: -120 });
      expect(onWheelNavigate).toHaveBeenCalledTimes(2);
      expect(onWheelNavigate).toHaveBeenLastCalledWith('prev');

      bridge.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not double-navigate when page script already handles wheel event', () => {
    const { iframe, doc, win } = createBridgeFixture(
      '<body><section class="active" id="s1">1</section><section id="s2">2</section></body>',
      {
        styleMapFactory: (d) =>
          new Map([
            [d.documentElement, { overflowY: 'hidden', overflowX: 'hidden' }],
            [d.body, { overflowY: 'hidden', overflowX: 'hidden' }]
          ])
      }
    );

    doc.addEventListener('wheel', () => {
      doc.getElementById('s1').classList.remove('active');
      doc.getElementById('s2').classList.add('active');
    });

    const onWheelNavigate = vi.fn();
    const bridge = createIframeBridge(iframe, { onWheelNavigate });
    dispatchWheel(doc, win, doc.getElementById('s1'), { deltaY: 120 });

    expect(onWheelNavigate).not.toHaveBeenCalled();
    bridge.destroy();
  });

  it('passes through Ctrl+wheel zoom and natively scrollable long pages', () => {
    const { iframe, doc, win } = createBridgeFixture(
      '<body><section id="s1">1</section><section id="s2">2</section></body>',
      { rootScrollHeight: 2400 }
    );

    const onWheelNavigate = vi.fn();
    const bridge = createIframeBridge(iframe, { onWheelNavigate });

    const zoomEvt = dispatchWheel(doc, win, doc.getElementById('s1'), {
      deltaY: 120,
      ctrlKey: true
    });
    expect(zoomEvt.defaultPrevented).toBe(false);
    expect(onWheelNavigate).not.toHaveBeenCalled();

    const scrollEvt = dispatchWheel(doc, win, doc.getElementById('s1'), { deltaY: 120 });
    expect(scrollEvt.defaultPrevented).toBe(false);
    expect(onWheelNavigate).not.toHaveBeenCalled();

    bridge.destroy();
  });

  it('allows synthetic click and keydown events during runWithEventPassthrough', () => {
    const { iframe, doc } = createBridgeFixture(
      '<body><button id="next-btn" type="button">Next</button></body>'
    );

    const btnClick = vi.fn();
    const keyListener = vi.fn();
    const btn = doc.getElementById('next-btn');
    btn.addEventListener('click', btnClick);
    doc.addEventListener('keydown', keyListener);

    const onSelect = vi.fn();
    const onNudge = vi.fn();
    const bridge = createIframeBridge(iframe, { onSelect, onNudge });

    // 正常编辑模式下拦截 click
    btn.click();
    expect(btnClick).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledWith(btn);

    // 放行状态下同时放行 click 与 keydown，且不触发编辑态选区/微调
    onSelect.mockClear();
    bridge.runWithEventPassthrough(() => {
      btn.click();
      doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(btnClick).toHaveBeenCalledTimes(1);
    expect(keyListener).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onNudge).not.toHaveBeenCalled();

    bridge.destroy();
  });

  it('intercepts external file drag/drop inside iframe and ignores non-file drags', () => {
    const { iframe, doc } = createBridgeFixture('<body><p id="p">Hello</p></body>');
    const onExternalFileDragEnter = vi.fn();
    const onExternalFileDrop = vi.fn();
    const bridge = createIframeBridge(iframe, {
      onExternalFileDragEnter,
      onExternalFileDrop
    });

    const target = doc.getElementById('p');
    const createDragEvent = (type, dataTransfer) => {
      const evt = new window.Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(evt, 'dataTransfer', { value: dataTransfer });
      return evt;
    };

    // 非文件拖拽不拦截、不回调
    const textDragEvt = createDragEvent('dragover', { types: ['text/plain'], files: [] });
    target.dispatchEvent(textDragEvt);
    expect(textDragEvt.defaultPrevented).toBe(false);
    expect(onExternalFileDragEnter).not.toHaveBeenCalled();

    const textDropEvt = createDragEvent('drop', { types: ['text/plain'], files: [] });
    target.dispatchEvent(textDropEvt);
    expect(textDropEvt.defaultPrevented).toBe(false);
    expect(onExternalFileDrop).not.toHaveBeenCalled();

    // 外部文件 dragenter / dragover 阻止默认导航并通知宿主
    const fileDragEnter = createDragEvent('dragenter', { types: ['Files'], files: [] });
    target.dispatchEvent(fileDragEnter);
    expect(fileDragEnter.defaultPrevented).toBe(true);
    expect(onExternalFileDragEnter).toHaveBeenCalledTimes(1);

    // 外部文件 drop 阻止默认导航并把文件转发给宿主
    const fakeFile = { name: 'deck.html', type: 'text/html' };
    const fileDrop = createDragEvent('drop', { types: ['Files'], files: [fakeFile] });
    target.dispatchEvent(fileDrop);
    expect(fileDrop.defaultPrevented).toBe(true);
    expect(onExternalFileDrop).toHaveBeenCalledTimes(1);
    expect(onExternalFileDrop).toHaveBeenCalledWith(fakeFile);

    bridge.destroy();
  });
});
