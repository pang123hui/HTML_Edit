import { isInternalNode } from './domActions.js';

const SLIDE_SELECTOR =
  'section, .slide, .page, .canvas-card, [data-slide], [data-page], [data-slide-index], .ppt-slide, .deck-slide';
const ACTIVE_SELECTOR =
  '.active, .is-active, .current, .present, .show, .visible, [aria-current="page"], [data-active="true"], [data-current="true"]';
const INDICATOR_SELECTOR =
  '[class*="page-num"], [class*="slide-num"], [class*="counter"], [id*="page-num"], [id*="slide-num"], [data-page-indicator]';

const NEXT_ATTR_RE =
  /(?:^|[-_\s])(next[-_]?slide|slide[-_]?next|btn[-_]?next|next[-_]?btn|next[-_]?page|page[-_]?next|nav[-_]?next|swiper-button-next|nextslide)(?:$|[-_\s(])/i;
const PREV_ATTR_RE =
  /(?:^|[-_\s])(prev[-_]?slide|slide[-_]?prev|btn[-_]?prev|prev[-_]?btn|prev[-_]?page|page[-_]?prev|nav[-_]?prev|previous[-_]?slide|swiper-button-prev|prevslide)(?:$|[-_\s(])/i;
const NEXT_TEXT_RE = /^(下一页|下页|next|›|»|→|▶)$/i;
const PREV_TEXT_RE = /^(上一页|上页|prev|previous|‹|«|←|◀)$/i;

const SMOOTH_NAV_WINDOW_MS = 650;
const navStateMap = new WeakMap();

function isScrollOverflowStyle(value) {
  return value === 'auto' || value === 'scroll' || value === 'overlay';
}

function isLockedOverflowStyle(value) {
  return value === 'hidden' || value === 'clip';
}

function isElementHidden(el, win) {
  if (!el || el.hidden) return true;
  const style = win?.getComputedStyle?.(el);
  if (!style) return false;
  return style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0';
}

function isRootScrollable(doc, win) {
  const root = doc.scrollingElement || doc.documentElement;
  const htmlStyle = doc.documentElement ? win.getComputedStyle?.(doc.documentElement) : null;
  const bodyStyle = doc.body ? win.getComputedStyle?.(doc.body) : null;
  const lockedY =
    isLockedOverflowStyle(htmlStyle?.overflowY) || isLockedOverflowStyle(bodyStyle?.overflowY);
  const lockedX =
    isLockedOverflowStyle(htmlStyle?.overflowX) || isLockedOverflowStyle(bodyStyle?.overflowX);
  const viewH = win.innerHeight || root?.clientHeight || 0;
  const viewW = win.innerWidth || root?.clientWidth || 0;
  return {
    root,
    lockedY,
    lockedX,
    y: !lockedY && Boolean(root) && root.scrollHeight > viewH + 4,
    x: !lockedX && Boolean(root) && root.scrollWidth > viewW + 4
  };
}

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
  const rootInfo = isRootScrollable(doc, win);
  if (rootInfo.y || rootInfo.x) {
    return null;
  }
  const candidates = Array.from(doc.body?.querySelectorAll('*') || []);
  let best = null;
  let bestSpan = 0;
  for (const el of candidates) {
    if (isInternalNode(el)) continue;
    const style = win.getComputedStyle?.(el);
    if (!style) continue;
    const scrollableY = isScrollOverflowStyle(style.overflowY) && el.scrollHeight > el.clientHeight + 8;
    const scrollableX = isScrollOverflowStyle(style.overflowX) && el.scrollWidth > el.clientWidth + 8;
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
 * 判断目标节点及其祖先/根视口在滚轮方向上是否仍可原生滚动。
 */
export function canNativeScrollInDirection(target, doc, win, deltaX = 0, deltaY = 0) {
  const useVertical = Math.abs(deltaY) >= Math.abs(deltaX);
  const delta = useVertical ? deltaY : deltaX;
  if (!delta || !doc || !win) return false;

  let node = target?.nodeType === 1 ? target : target?.parentElement;
  while (node && node !== doc.documentElement) {
    if (!isInternalNode(node)) {
      const style = win.getComputedStyle?.(node);
      if (style) {
        if (useVertical && isScrollOverflowStyle(style.overflowY) && node.scrollHeight > node.clientHeight + 4) {
          if (delta > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 2) return true;
          if (delta < 0 && node.scrollTop > 2) return true;
        }
        if (!useVertical && isScrollOverflowStyle(style.overflowX) && node.scrollWidth > node.clientWidth + 4) {
          if (delta > 0 && node.scrollLeft + node.clientWidth < node.scrollWidth - 2) return true;
          if (delta < 0 && node.scrollLeft > 2) return true;
        }
      }
    }
    node = node.parentElement;
  }

  const rootInfo = isRootScrollable(doc, win);
  const root = rootInfo.root;
  if (useVertical && rootInfo.y && root) {
    const scrollY = win.scrollY ?? root.scrollTop ?? 0;
    const viewH = win.innerHeight || root.clientHeight || 0;
    if (delta > 0 && scrollY + viewH < root.scrollHeight - 2) return true;
    if (delta < 0 && scrollY > 2) return true;
  }
  if (!useVertical && rootInfo.x && root) {
    const scrollX = win.scrollX ?? root.scrollLeft ?? 0;
    const viewW = win.innerWidth || root.clientWidth || 0;
    if (delta > 0 && scrollX + viewW < root.scrollWidth - 2) return true;
    if (delta < 0 && scrollX > 2) return true;
  }
  return false;
}

/**
 * 探测页面内自带的上一页/下一页控制按钮。
 */
export function findNativeNavButton(doc, win, direction) {
  if (!doc?.body) return null;
  const attrRe = direction === 'next' ? NEXT_ATTR_RE : PREV_ATTR_RE;
  const textRe = direction === 'next' ? NEXT_TEXT_RE : PREV_TEXT_RE;
  const candidates = doc.body.querySelectorAll('button, a, [role="button"]');

  for (const el of candidates) {
    if (isInternalNode(el)) continue;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    if (isElementHidden(el, win)) continue;

    const meta = [
      el.id || '',
      typeof el.className === 'string' ? el.className : '',
      el.getAttribute('aria-label') || '',
      el.getAttribute('title') || '',
      el.getAttribute('data-action') || '',
      el.getAttribute('onclick') || ''
    ].join(' ');
    if (attrRe.test(meta)) return el;

    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (text && text.length <= 10 && textRe.test(text)) return el;
  }
  return null;
}

/**
 * 判断当前文档是否为适合滚轮翻页的多页/演示型页面（避免拦截普通短静态页）。
 */
export function isPaginatedDeck(doc, win, slides = findSlideElements(doc)) {
  if (!doc || !win) return false;
  if (win.Reveal) return true;
  if (slides.length >= 2) return true;
  if (findNativeNavButton(doc, win, 'next') || findNativeNavButton(doc, win, 'prev')) return true;

  const container = findPrimaryScrollContainer(doc, win);
  if (container) {
    const style = win.getComputedStyle?.(container);
    if (style && isScrollOverflowStyle(style.overflowX) && container.scrollWidth > container.clientWidth + 8) {
      return true;
    }
  }

  const rootInfo = isRootScrollable(doc, win);
  const hasContent = Boolean(doc.body && doc.body.textContent?.trim().length > 0);
  return rootInfo.lockedY && hasContent;
}

function readNodeDeckAttrs(el) {
  if (!el) return '';
  return `${el.className || ''}@${el.getAttribute('style') || ''}:${el.getAttribute('data-slide') || ''}:${el.getAttribute('data-page') || ''}:${el.getAttribute('data-index') || ''}:${el.getAttribute('data-current') || ''}`;
}

/**
 * 采集页面可视/激活状态签名，用于判断合成事件或页面脚本是否已触发翻页。
 */
export function captureNavigationSignature(doc, win, slides = []) {
  const rootSig = `${readNodeDeckAttrs(doc.documentElement)}|${readNodeDeckAttrs(doc.body)}`;
  const activeEls = Array.from(doc.querySelectorAll(ACTIVE_SELECTOR)).filter((el) => !isInternalNode(el));
  const activeSig = activeEls.map((el) => `${el.tagName}:${el.id}:${el.className}`).join('|');
  const trackSig = slides
    .map(
      (el) =>
        `${el.className}@${el.getAttribute('style') || ''}#${el.hidden ? 1 : 0}:${el.getAttribute('aria-hidden') || ''}`
    )
    .join(';');

  const ancestors = [];
  let parent = slides[0]?.parentElement;
  for (let i = 0; i < 2 && parent && parent !== doc.body && parent !== doc.documentElement; i += 1) {
    ancestors.push(
      `${parent.className}@${parent.getAttribute('style') || ''}@${parent.scrollLeft || 0},${parent.scrollTop || 0}`
    );
    parent = parent.parentElement;
  }

  const indicatorSig = Array.from(doc.querySelectorAll(INDICATOR_SELECTOR))
    .filter((el) => !isInternalNode(el))
    .slice(0, 6)
    .map((el) => (el.textContent || '').trim().slice(0, 32))
    .join('|');

  const scrollContainer = findPrimaryScrollContainer(doc, win);
  const scX = scrollContainer ? scrollContainer.scrollLeft : win.scrollX ?? 0;
  const scY = scrollContainer ? scrollContainer.scrollTop : win.scrollY ?? 0;
  return `${scX},${scY}#${win.location?.hash || ''}#${rootSig}#${activeSig}#${trackSig}#${ancestors.join('|')}#${indicatorSig}`;
}

function dispatchKey(doc, win, key, code, keyCode) {
  const KeyEventCtor = win.KeyboardEvent || KeyboardEvent;
  const evt = new KeyEventCtor('keydown', {
    key,
    code,
    keyCode,
    which: keyCode,
    bubbles: true,
    cancelable: true,
    composed: true
  });
  const target = doc.body || doc.documentElement || doc;
  target.dispatchEvent(evt);
  return Boolean(evt.defaultPrevented);
}

function isSlidesHorizontal(slides, win) {
  const visible = slides.filter((el) => !isElementHidden(el, win));
  const pair = visible.length >= 2 ? visible : slides;
  if (pair.length < 2) return false;
  const r0 = pair[0].getBoundingClientRect();
  const r1 = pair[1].getBoundingClientRect();
  return Math.abs(r1.left - r0.left) > Math.abs(r1.top - r0.top);
}

function isScrolledToEnd(doc, win, container, horizontal) {
  if (container) {
    return horizontal
      ? container.scrollLeft + container.clientWidth >= container.scrollWidth - 2
      : container.scrollTop + container.clientHeight >= container.scrollHeight - 2;
  }
  const root = doc.scrollingElement || doc.documentElement;
  if (!root) return false;
  return horizontal
    ? (win.scrollX ?? 0) + (win.innerWidth || root.clientWidth || 0) >= root.scrollWidth - 2
    : (win.scrollY ?? 0) + (win.innerHeight || root.clientHeight || 0) >= root.scrollHeight - 2;
}

function findCurrentSlideIndex(slides, doc, win, container) {
  if (slides.length === 0) return 0;

  const activeIndices = [];
  const visibleIndices = [];
  slides.forEach((el, idx) => {
    if (el.matches(ACTIVE_SELECTOR)) activeIndices.push(idx);
    if (!isElementHidden(el, win)) visibleIndices.push(idx);
  });
  if (activeIndices.length === 1) return activeIndices[0];
  if (visibleIndices.length === 1) return visibleIndices[0];

  const prevState = navStateMap.get(doc);
  if (prevState && Date.now() - prevState.at < SMOOTH_NAV_WINDOW_MS && prevState.index < slides.length) {
    return prevState.index;
  }

  const horizontal = isSlidesHorizontal(slides, win);
  if (prevState?.index === slides.length - 1 && isScrolledToEnd(doc, win, container, horizontal)) {
    return slides.length - 1;
  }

  const refRect = container?.getBoundingClientRect?.();
  const refPos = horizontal ? refRect?.left || 0 : refRect?.top || 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  slides.forEach((el, idx) => {
    const rect = el.getBoundingClientRect();
    const dist = Math.abs((horizontal ? rect.left : rect.top) - refPos);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

function scrollSlideIntoView(slides, targetIdx, win, container) {
  const target = slides[targetIdx];
  if (container && typeof container.scrollTo === 'function') {
    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const horizontal = isSlidesHorizontal(slides, win);
    if (horizontal) {
      container.scrollTo({
        left: container.scrollLeft + (targetRect.left - containerRect.left),
        behavior: 'smooth'
      });
    } else {
      container.scrollTo({
        top: container.scrollTop + (targetRect.top - containerRect.top),
        behavior: 'smooth'
      });
    }
    return;
  }
  target.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'start' });
}

function scrollFallbackViewport(doc, win, container, isNext) {
  const dir = isNext ? 1 : -1;
  if (container) {
    const style = win.getComputedStyle?.(container);
    const canY =
      (!style || isScrollOverflowStyle(style.overflowY)) &&
      container.scrollHeight > container.clientHeight + 8;
    const canX =
      (!style || isScrollOverflowStyle(style.overflowX)) &&
      container.scrollWidth > container.clientWidth + 8;
    if (canY) {
      const atBound = isNext
        ? container.scrollTop + container.clientHeight >= container.scrollHeight - 2
        : container.scrollTop <= 2;
      if (atBound) return { ok: false, method: 'boundary', boundary: isNext ? 'end' : 'start' };
      const step = Math.round((container.clientHeight || win.innerHeight || 600) * 0.88) * dir;
      container.scrollBy({ top: step, behavior: 'smooth' });
      return { ok: true, method: 'viewport-scroll' };
    }
    if (canX) {
      const atBound = isNext
        ? container.scrollLeft + container.clientWidth >= container.scrollWidth - 2
        : container.scrollLeft <= 2;
      if (atBound) return { ok: false, method: 'boundary', boundary: isNext ? 'end' : 'start' };
      const step = Math.round((container.clientWidth || win.innerWidth || 800) * 0.88) * dir;
      container.scrollBy({ left: step, behavior: 'smooth' });
      return { ok: true, method: 'viewport-scroll' };
    }
    return { ok: false, method: 'unscrollable' };
  }

  const rootInfo = isRootScrollable(doc, win);
  const root = rootInfo.root;
  if (rootInfo.y && root) {
    const scrollY = win.scrollY ?? root.scrollTop ?? 0;
    const viewH = win.innerHeight || root.clientHeight || 600;
    const atBound = isNext ? scrollY + viewH >= root.scrollHeight - 2 : scrollY <= 2;
    if (atBound) return { ok: false, method: 'boundary', boundary: isNext ? 'end' : 'start' };
    win.scrollBy({ top: Math.round(viewH * 0.88) * dir, behavior: 'smooth' });
    return { ok: true, method: 'viewport-scroll' };
  }
  if (rootInfo.x && root) {
    const scrollX = win.scrollX ?? root.scrollLeft ?? 0;
    const viewW = win.innerWidth || root.clientWidth || 800;
    const atBound = isNext ? scrollX + viewW >= root.scrollWidth - 2 : scrollX <= 2;
    if (atBound) return { ok: false, method: 'boundary', boundary: isNext ? 'end' : 'start' };
    win.scrollBy({ left: Math.round(viewW * 0.88) * dir, behavior: 'smooth' });
    return { ok: true, method: 'viewport-scroll' };
  }
  return { ok: false, method: 'unscrollable' };
}

/**
 * 通用翻页调度：依次尝试 Reveal API、页面键盘监听、原生翻页按钮、幻灯片节点滚动与视口滚动。
 * @param {HTMLIFrameElement} iframe
 * @param {'prev'|'next'} direction
 * @param {{ passthrough?: (fn: () => void) => void }} [options]
 * @returns {{ ok: boolean, method: string, index?: number, total?: number, boundary?: 'start'|'end' }}
 */
export function navigateSlide(iframe, direction, { passthrough } = {}) {
  const doc = iframe?.contentDocument;
  const win = iframe?.contentWindow;
  if (!doc || !win) {
    return { ok: false, method: 'unavailable' };
  }

  const isNext = direction === 'next';

  if (win.Reveal && typeof win.Reveal.next === 'function' && typeof win.Reveal.prev === 'function') {
    const beforeIdx = typeof win.Reveal.getIndices === 'function' ? win.Reveal.getIndices() : null;
    if (isNext) win.Reveal.next();
    else win.Reveal.prev();
    const afterIdx = typeof win.Reveal.getIndices === 'function' ? win.Reveal.getIndices() : null;
    if (
      beforeIdx &&
      afterIdx &&
      beforeIdx.h === afterIdx.h &&
      beforeIdx.v === afterIdx.v &&
      beforeIdx.f === afterIdx.f
    ) {
      return { ok: false, method: 'reveal', boundary: isNext ? 'end' : 'start' };
    }
    return { ok: true, method: 'reveal' };
  }

  const slides = findSlideElements(doc);
  const beforeSig = captureNavigationSignature(doc, win, slides);
  const run = passthrough || ((fn) => fn());
  const keyPairs = isNext
    ? [
        ['ArrowRight', 'ArrowRight', 39],
        ['ArrowDown', 'ArrowDown', 40],
        ['PageDown', 'PageDown', 34]
      ]
    : [
        ['ArrowLeft', 'ArrowLeft', 37],
        ['ArrowUp', 'ArrowUp', 38],
        ['PageUp', 'PageUp', 33]
      ];

  for (const [key, code, keyCode] of keyPairs) {
    let prevented = false;
    run(() => {
      prevented = dispatchKey(doc, win, key, code, keyCode);
    });
    if (prevented || captureNavigationSignature(doc, win, slides) !== beforeSig) {
      return { ok: true, method: 'keyboard' };
    }
  }

  const nativeBtn = findNativeNavButton(doc, win, direction);
  if (nativeBtn) {
    run(() => nativeBtn.click());
    if (captureNavigationSignature(doc, win, slides) !== beforeSig) {
      return { ok: true, method: 'native-button' };
    }
  }

  const container = findPrimaryScrollContainer(doc, win);
  if (slides.length >= 2) {
    const currentIdx = findCurrentSlideIndex(slides, doc, win, container);
    const targetIdx = Math.min(slides.length - 1, Math.max(0, currentIdx + (isNext ? 1 : -1)));
    if (targetIdx === currentIdx) {
      return {
        ok: false,
        method: 'boundary',
        index: currentIdx,
        total: slides.length,
        boundary: isNext ? 'end' : 'start'
      };
    }
    navStateMap.set(doc, { index: targetIdx, at: Date.now() });
    scrollSlideIntoView(slides, targetIdx, win, container);
    return { ok: true, method: 'slide-scroll', index: targetIdx, total: slides.length };
  }

  return scrollFallbackViewport(doc, win, container, isNext);
}

/**
 * 读取当前演示文档的分页进度（1-based），单页文档返回 null。
 * @param {HTMLIFrameElement|null} iframe
 * @returns {{ current: number, total: number }|null}
 */
export function getSlideProgress(iframe) {
  const doc = iframe?.contentDocument;
  const win = iframe?.contentWindow;
  if (!doc || !win) return null;

  if (
    win.Reveal &&
    typeof win.Reveal.getTotalSlides === 'function' &&
    typeof win.Reveal.getIndices === 'function'
  ) {
    const total = win.Reveal.getTotalSlides();
    const indices = win.Reveal.getIndices();
    if (total >= 2) {
      return {
        current: Math.min(total, Math.max(1, (indices?.h || 0) + 1)),
        total
      };
    }
  }

  const slides = findSlideElements(doc);
  if (slides.length < 2) return null;
  const container = findPrimaryScrollContainer(doc, win);
  const currentIdx = findCurrentSlideIndex(slides, doc, win, container);
  return { current: currentIdx + 1, total: slides.length };
}
