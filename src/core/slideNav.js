import { isInternalNode } from './domActions.js';

const SLIDE_SELECTOR = 'section, .slide, .page, .canvas-card, [data-slide], [data-page]';

/**
 * 查找用户文档中的顶层幻灯片/分页容器（跳过内部节点并去重嵌套子命中）。
 * @param {Document|null} doc
 * @returns {Element[]}
 */
export function findSlideElements(doc) {
  if (!doc || !doc.body) return [];
  const raw = Array.from(doc.body.querySelectorAll(SLIDE_SELECTOR)).filter(
    (el) => !isInternalNode(el)
  );
  const topLevel = raw.filter((el) => !raw.some((other) => other !== el && other.contains(el)));
  return topLevel.length >= 2 ? topLevel : [];
}

/**
 * 查找非 window 的主滚动容器（适配全屏 flex/overflow 容器型 PPT）。
 */
export function findPrimaryScrollContainer(doc, win) {
  const root = doc.scrollingElement || doc.documentElement;
  if (root && (root.scrollHeight > win.innerHeight + 4 || root.scrollWidth > win.innerWidth + 4)) {
    return null;
  }
  const candidates = Array.from(doc.body?.querySelectorAll('*') || []);
  let best = null;
  let bestSpan = 0;
  for (const el of candidates) {
    if (isInternalNode(el)) continue;
    const style = win.getComputedStyle(el);
    const scrollableY =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight + 8;
    const scrollableX =
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 8;
    if (scrollableY || scrollableX) {
      const span = Math.max(el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth);
      if (span > bestSpan) {
        bestSpan = span;
        best = el;
      }
    }
  }
  return best;
}

/**
 * 采集页面可视/激活状态签名，用于判断合成键盘事件是否已被用户页面脚本消费。
 */
export function captureNavigationSignature(doc, win, slides = []) {
  const activeEls = Array.from(doc.querySelectorAll('.active, .current, [aria-current="page"]'));
  const activeSig = activeEls.map((el) => `${el.tagName}:${el.id}:${el.className}`).join('|');
  const trackSig = slides
    .slice(0, 6)
    .map((el) => `${el.className}@${el.getAttribute('style') || ''}`)
    .join(';');
  const scrollContainer = findPrimaryScrollContainer(doc, win);
  const scX = scrollContainer ? scrollContainer.scrollLeft : win.scrollX;
  const scY = scrollContainer ? scrollContainer.scrollTop : win.scrollY;
  return `${scX},${scY}#${win.location.hash}#${activeSig}#${trackSig}`;
}

function dispatchKey(doc, key, code) {
  const evt = new KeyboardEvent('keydown', {
    key,
    code,
    bubbles: true,
    cancelable: true
  });
  doc.dispatchEvent(evt);
  doc.body?.dispatchEvent(evt);
}

function findCurrentSlideIndex(slides) {
  if (slides.length === 0) return 0;
  const r0 = slides[0].getBoundingClientRect();
  const r1 = slides[1].getBoundingClientRect();
  const horizontal = Math.abs(r1.left - r0.left) > Math.abs(r1.top - r0.top);

  let bestIdx = 0;
  let bestDist = Infinity;
  slides.forEach((el, idx) => {
    const rect = el.getBoundingClientRect();
    const dist = horizontal ? Math.abs(rect.left) : Math.abs(rect.top);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

/**
 * 通用翻页调度：依次尝试 Reveal API、页面原生键盘监听、幻灯片节点滚动与视口滚动兜底。
 * @param {HTMLIFrameElement} iframe
 * @param {'prev'|'next'} direction
 * @param {{ passthrough?: (fn: () => void) => void }} [options]
 * @returns {{ ok: boolean, method: string, index?: number, total?: number }}
 */
export function navigateSlide(iframe, direction, { passthrough } = {}) {
  const doc = iframe?.contentDocument;
  const win = iframe?.contentWindow;
  if (!doc || !win) {
    return { ok: false, method: 'unavailable' };
  }

  const isNext = direction === 'next';

  if (win.Reveal && typeof win.Reveal.next === 'function' && typeof win.Reveal.prev === 'function') {
    if (isNext) win.Reveal.next();
    else win.Reveal.prev();
    return { ok: true, method: 'reveal' };
  }

  const slides = findSlideElements(doc);
  const beforeSig = captureNavigationSignature(doc, win, slides);
  const run = passthrough || ((fn) => fn());

  run(() => {
    dispatchKey(doc, isNext ? 'ArrowRight' : 'ArrowLeft', isNext ? 'ArrowRight' : 'ArrowLeft');
  });
  if (captureNavigationSignature(doc, win, slides) !== beforeSig) {
    return { ok: true, method: 'keyboard' };
  }

  run(() => {
    dispatchKey(doc, isNext ? 'PageDown' : 'PageUp', isNext ? 'PageDown' : 'PageUp');
  });
  if (captureNavigationSignature(doc, win, slides) !== beforeSig) {
    return { ok: true, method: 'keyboard' };
  }

  if (slides.length >= 2) {
    const currentIdx = findCurrentSlideIndex(slides);
    const targetIdx = Math.min(slides.length - 1, Math.max(0, currentIdx + (isNext ? 1 : -1)));
    slides[targetIdx].scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'start' });
    return { ok: true, method: 'slide-scroll', index: targetIdx, total: slides.length };
  }

  const step = Math.round((win.innerHeight || 600) * 0.88) * (isNext ? 1 : -1);
  const container = findPrimaryScrollContainer(doc, win);
  if (container) {
    container.scrollBy({ top: step, behavior: 'smooth' });
  } else {
    win.scrollBy({ top: step, behavior: 'smooth' });
  }
  return { ok: true, method: 'viewport-scroll' };
}
