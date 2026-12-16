import { describe, expect, it, vi } from 'vitest';
import { INTERNAL_ATTR } from '../src/core/serializer.js';
import { findSlideElements, navigateSlide } from '../src/core/slideNav.js';

function createMockIframe(html, { reveal = null } = {}) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const win = {
    innerHeight: 800,
    innerWidth: 1200,
    scrollX: 0,
    scrollY: 0,
    location: { hash: '' },
    Reveal: reveal,
    getComputedStyle: () => ({ overflowY: 'visible', overflowX: 'visible' }),
    scrollBy: vi.fn()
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

  it('prefers Reveal API when available', () => {
    const reveal = { next: vi.fn(), prev: vi.fn() };
    const iframe = createMockIframe('<body><section>1</section><section>2</section></body>', {
      reveal
    });

    expect(navigateSlide(iframe, 'next')).toEqual({ ok: true, method: 'reveal' });
    expect(reveal.next).toHaveBeenCalledTimes(1);

    expect(navigateSlide(iframe, 'prev')).toEqual({ ok: true, method: 'reveal' });
    expect(reveal.prev).toHaveBeenCalledTimes(1);
  });

  it('detects native deck keyboard listener changes using passthrough', () => {
    const iframe = createMockIframe(
      '<body><div class="slide active" id="s1">1</div><div class="slide" id="s2">2</div></body>'
    );
    iframe.contentDocument.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        iframe.contentDocument.getElementById('s1').classList.remove('active');
        iframe.contentDocument.getElementById('s2').classList.add('active');
      }
    });

    const passthrough = vi.fn((fn) => fn());
    const result = navigateSlide(iframe, 'next', { passthrough });
    expect(result).toEqual({ ok: true, method: 'keyboard' });
    expect(passthrough).toHaveBeenCalledTimes(1);
  });

  it('falls back to scrolling between slide elements when no JS listener handles keys', () => {
    const iframe = createMockIframe(
      '<body><section id="s1">1</section><section id="s2">2</section></body>'
    );
    const slides = Array.from(iframe.contentDocument.querySelectorAll('section'));
    slides[0].getBoundingClientRect = () => ({ top: 0, left: 0 });
    slides[1].getBoundingClientRect = () => ({ top: 600, left: 0 });
    slides[1].scrollIntoView = vi.fn();

    const result = navigateSlide(iframe, 'next');
    expect(result).toEqual({ ok: true, method: 'slide-scroll', index: 1, total: 2 });
    expect(slides[1].scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
