import { describe, expect, it, vi } from 'vitest';
import { INTERNAL_ATTR } from '../src/core/serializer.js';
import {
  canNativeScrollInDirection,
  findPrimaryScrollContainer,
  findSlideElements,
  getSlideProgress,
  navigateSlide
} from '../src/core/slideNav.js';

function createMockIframe(html, { reveal = null, styleMap = null, winOverrides = {} } = {}) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const win = {
    innerHeight: 800,
    innerWidth: 1200,
    scrollX: 0,
    scrollY: 0,
    location: { hash: '' },
    Reveal: reveal,
    KeyboardEvent: window.KeyboardEvent,
    getComputedStyle: (el) =>
      styleMap?.get(el) || { overflowY: 'visible', overflowX: 'visible', display: 'block', opacity: '1' },
    scrollBy: vi.fn(),
    ...winOverrides
  };
  return { contentDocument: doc, contentWindow: win };
}

describe('slideNav', () => {
  it('finds top-level slides while deduplicating nested matches and ignoring internal nodes', () => {
    const doc = new DOMParser().parseFromString(
      `<body>
        <div ${INTERNAL_ATTR}="true" class="slide">Internal</div>
        <section class="slide" id="s1"><div class="page">Nested</div></section>
        <section class="slide" id="s2">Slide 2</section>
      </body>`,
      'text/html'
    );

    const slides = findSlideElements(doc);
    expect(slides.map((el) => el.id)).toEqual(['s1', 's2']);
  });

  it('prefers Reveal API when available and detects boundaries via getIndices', () => {
    let idx = 0;
    const reveal = {
      getIndices: () => ({ h: idx, v: 0, f: 0 }),
      next: vi.fn(() => {
        if (idx < 1) idx += 1;
      }),
      prev: vi.fn(() => {
        if (idx > 0) idx -= 1;
      })
    };
    const iframe = createMockIframe('<body><section>1</section><section>2</section></body>', {
      reveal
    });

    expect(navigateSlide(iframe, 'next')).toEqual({ ok: true, method: 'reveal' });
    expect(navigateSlide(iframe, 'next')).toEqual({
      ok: false,
      method: 'reveal',
      boundary: 'end'
    });
    expect(navigateSlide(iframe, 'prev')).toEqual({ ok: true, method: 'reveal' });
    expect(navigateSlide(iframe, 'prev')).toEqual({
      ok: false,
      method: 'reveal',
      boundary: 'start'
    });
  });

  it('dispatches keydown only once so native deck scripts do not skip two slides', () => {
    const iframe = createMockIframe(
      '<body><div class="slide active" id="s1">1</div><div class="slide" id="s2">2</div><div class="slide" id="s3">3</div></body>'
    );
    let current = 0;
    const ids = ['s1', 's2', 's3'];
    const listener = vi.fn((e) => {
      if (e.key === 'ArrowRight' && current < 2) {
        iframe.contentDocument.getElementById(ids[current]).classList.remove('active');
        current += 1;
        iframe.contentDocument.getElementById(ids[current]).classList.add('active');
      }
    });
    iframe.contentDocument.addEventListener('keydown', listener);

    const passthrough = vi.fn((fn) => fn());
    const result = navigateSlide(iframe, 'next', { passthrough });
    expect(result).toEqual({ ok: true, method: 'keyboard' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(current).toBe(1);
  });

  it('detects transform style changes on track parent and respects defaultPrevented', () => {
    const iframe = createMockIframe(
      '<body><div id="track" style="transform: translateX(0vw)"><section>1</section><section>2</section></div></body>'
    );
    const track = iframe.contentDocument.getElementById('track');
    iframe.contentDocument.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        track.style.transform = 'translateX(-100vw)';
      }
    });
    expect(navigateSlide(iframe, 'next')).toEqual({ ok: true, method: 'keyboard' });

    const asyncIframe = createMockIframe('<body><section id="a">1</section><section id="b">2</section></body>');
    const slides = Array.from(asyncIframe.contentDocument.querySelectorAll('section'));
    slides[1].scrollIntoView = vi.fn();
    asyncIframe.contentDocument.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') e.preventDefault();
    });
    expect(navigateSlide(asyncIframe, 'next')).toEqual({ ok: true, method: 'keyboard' });
    expect(slides[1].scrollIntoView).not.toHaveBeenCalled();
  });

  it('falls back to ArrowDown/ArrowUp when horizontal arrow keys are ignored', () => {
    const iframe = createMockIframe(
      '<body><section class="slide active" id="s1">1</section><section class="slide" id="s2">2</section></body>'
    );
    iframe.contentDocument.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        iframe.contentDocument.getElementById('s1').classList.remove('active');
        iframe.contentDocument.getElementById('s2').classList.add('active');
      }
    });

    expect(navigateSlide(iframe, 'next')).toEqual({ ok: true, method: 'keyboard' });
    expect(iframe.contentDocument.getElementById('s2').classList.contains('active')).toBe(true);
  });

  it('clicks native deck navigation buttons via passthrough when key listeners do not respond', () => {
    const iframe = createMockIframe(
      `<body>
        <div class="slide active" id="s1">1</div>
        <div class="slide" id="s2">2</div>
        <button id="btn-next" type="button">下一页</button>
      </body>`
    );
    iframe.contentDocument.getElementById('btn-next').addEventListener('click', () => {
      iframe.contentDocument.getElementById('s1').classList.remove('active');
      iframe.contentDocument.getElementById('s2').classList.add('active');
    });

    const passthrough = vi.fn((fn) => fn());
    const result = navigateSlide(iframe, 'next', { passthrough });
    expect(result).toEqual({ ok: true, method: 'native-button' });
    expect(iframe.contentDocument.getElementById('s2').classList.contains('active')).toBe(true);
  });

  it('finds inner scroll container when root has overflow hidden and scrolls horizontal container', () => {
    const iframe = createMockIframe(
      '<body><div id="scroller"><section id="s1">1</section><section id="s2">2</section></div></body>'
    );
    const doc = iframe.contentDocument;
    const scroller = doc.getElementById('scroller');
    const styleMap = new Map([
      [doc.documentElement, { overflowY: 'hidden', overflowX: 'hidden' }],
      [doc.body, { overflowY: 'hidden', overflowX: 'hidden' }],
      [scroller, { overflowY: 'hidden', overflowX: 'auto' }]
    ]);
    iframe.contentWindow.getComputedStyle = (el) =>
      styleMap.get(el) || { overflowY: 'visible', overflowX: 'visible' };

    Object.defineProperty(doc.documentElement, 'scrollHeight', { value: 2400, configurable: true });
    Object.defineProperty(scroller, 'clientWidth', { value: 1000, configurable: true });
    Object.defineProperty(scroller, 'scrollWidth', { value: 2000, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 800, configurable: true });
    Object.defineProperty(scroller, 'scrollHeight', { value: 800, configurable: true });
    scroller.getBoundingClientRect = () => ({ top: 0, left: 0 });
    scroller.scrollTo = vi.fn();

    const s1 = doc.getElementById('s1');
    const s2 = doc.getElementById('s2');
    s1.getBoundingClientRect = () => ({ top: 0, left: 0 });
    s2.getBoundingClientRect = () => ({ top: 0, left: 1000 });

    expect(findPrimaryScrollContainer(doc, iframe.contentWindow)).toBe(scroller);
    const result = navigateSlide(iframe, 'next');
    expect(result).toEqual({ ok: true, method: 'slide-scroll', index: 1, total: 2 });
    expect(scroller.scrollTo).toHaveBeenCalledWith({ left: 1000, behavior: 'smooth' });
  });

  it('detects slide-scroll boundaries and unscrollable single pages', () => {
    const iframe = createMockIframe('<body><section id="s1">1</section><section id="s2">2</section></body>');
    const slides = Array.from(iframe.contentDocument.querySelectorAll('section'));
    slides[0].getBoundingClientRect = () => ({ top: 0, left: 0 });
    slides[1].getBoundingClientRect = () => ({ top: 600, left: 0 });
    slides[1].scrollIntoView = vi.fn();

    expect(navigateSlide(iframe, 'prev')).toEqual({
      ok: false,
      method: 'boundary',
      index: 0,
      total: 2,
      boundary: 'start'
    });
    expect(navigateSlide(iframe, 'next')).toEqual({
      ok: true,
      method: 'slide-scroll',
      index: 1,
      total: 2
    });
    expect(slides[1].scrollIntoView).toHaveBeenCalledTimes(1);

    const singleIframe = createMockIframe('<body><main>Short single page</main></body>');
    expect(navigateSlide(singleIframe, 'next')).toEqual({ ok: false, method: 'unscrollable' });
  });

  it('accurately checks native scroll headroom with canNativeScrollInDirection', () => {
    const iframe = createMockIframe('<body><div id="box"><p id="inner">Text</p></div></body>');
    const doc = iframe.contentDocument;
    const box = doc.getElementById('box');
    const inner = doc.getElementById('inner');
    iframe.contentWindow.getComputedStyle = (el) =>
      el === box ? { overflowY: 'auto', overflowX: 'visible' } : { overflowY: 'visible', overflowX: 'visible' };

    Object.defineProperty(box, 'clientHeight', { value: 200, configurable: true });
    Object.defineProperty(box, 'scrollHeight', { value: 600, configurable: true });
    box.scrollTop = 0;

    expect(canNativeScrollInDirection(inner, doc, iframe.contentWindow, 0, 120)).toBe(true);
    expect(canNativeScrollInDirection(inner, doc, iframe.contentWindow, 0, -120)).toBe(false);

    box.scrollTop = 400;
    expect(canNativeScrollInDirection(inner, doc, iframe.contentWindow, 0, 120)).toBe(false);
    expect(canNativeScrollInDirection(inner, doc, iframe.contentWindow, 0, -120)).toBe(true);
  });

  it('reports slide progress for multi-slide decks and null for single pages', () => {
    const multi = createMockIframe(
      '<body><section class="slide">1</section><section class="slide active">2</section><section class="slide">3</section></body>'
    );
    expect(getSlideProgress(multi)).toEqual({ current: 2, total: 3 });

    const single = createMockIframe('<body><main>Single</main></body>');
    expect(getSlideProgress(single)).toBeNull();
  });
});
