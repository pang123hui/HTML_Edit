import { describe, expect, it } from 'vitest';
import {
  applyElementOffset,
  applyElementSize,
  canMoveDown,
  canMoveUp,
  computeDragDelta,
  computeResizeRect,
  deleteElement,
  duplicateElement,
  formatElementLabel,
  getElementPath,
  insertTextElementAfter,
  isEditableTextElement,
  moveElementDown,
  moveElementUp,
  readElementOffset,
  readElementScale,
  readElementSize,
  resetElementOffset,
  resetElementSize,
  resolveElementPath,
  rgbToHex
} from '../src/core/domActions.js';
import { INTERNAL_ATTR } from '../src/core/serializer.js';

describe('domActions', () => {
  it('moves siblings up and down while respecting boundaries', () => {
    const doc = new DOMParser().parseFromString(
      '<body><ul id="list"><li id="a">A</li><li id="b">B</li><li id="c">C</li></ul></body>',
      'text/html'
    );
    const a = doc.getElementById('a');
    const b = doc.getElementById('b');
    const c = doc.getElementById('c');

    expect(canMoveUp(a)).toBe(false);
    expect(canMoveDown(a)).toBe(true);
    expect(canMoveDown(c)).toBe(false);

    expect(moveElementUp(b)).toBe(true);
    expect(Array.from(doc.getElementById('list').children).map((el) => el.id)).toEqual([
      'b',
      'a',
      'c'
    ]);

    expect(moveElementDown(b)).toBe(true);
    expect(Array.from(doc.getElementById('list').children).map((el) => el.id)).toEqual([
      'a',
      'b',
      'c'
    ]);
  });

  it('duplicates elements cleanly and deduplicates id', () => {
    const doc = new DOMParser().parseFromString(
      '<body><div id="card" class="box htmledit-selected" data-htmledit-editing="true"><p>Hi</p></div></body>',
      'text/html'
    );
    const card = doc.getElementById('card');
    const clone = duplicateElement(card);

    expect(clone).not.toBeNull();
    expect(clone.id).toBe('card-copy');
    expect(clone.classList.contains('htmledit-selected')).toBe(false);
    expect(clone.hasAttribute('data-htmledit-editing')).toBe(false);
    expect(doc.body.children.length).toBe(2);
  });

  it('deletes target element without affecting siblings', () => {
    const doc = new DOMParser().parseFromString(
      '<body><div id="one">1</div><div id="two">2</div></body>',
      'text/html'
    );
    const two = doc.getElementById('two');

    deleteElement(two);
    expect(doc.getElementById('two')).toBeNull();
    expect(doc.getElementById('one')).not.toBeNull();
  });

  it('round-trips element paths while ignoring internal nodes', () => {
    const doc = new DOMParser().parseFromString(
      `<body><div ${INTERNAL_ATTR}="true"></div><section><p>0</p><p id="target">1</p></section></body>`,
      'text/html'
    );
    const target = doc.getElementById('target');
    const path = getElementPath(target, doc.body);

    expect(path).toEqual([0, 1]);
    expect(resolveElementPath(path, doc.body)).toBe(target);
  });

  it('formats element labels, checks text editability, and parses rgb/rgba', () => {
    const doc = new DOMParser().parseFromString(
      '<body><h1 class="title htmledit-selected">Hi</h1><img id="pic" /></body>',
      'text/html'
    );
    const h1 = doc.querySelector('h1');
    const img = doc.querySelector('img');

    expect(formatElementLabel(h1)).toBe('h1.title');
    expect(formatElementLabel(img)).toBe('img#pic');
    expect(isEditableTextElement(h1)).toBe(true);
    expect(isEditableTextElement(img)).toBe(false);

    expect(rgbToHex('rgb(31, 94, 255)')).toEqual({ hex: '#1f5eff', isTransparent: false });
    expect(rgbToHex('rgba(0, 0, 0, 0)')).toEqual({ hex: '#ffffff', isTransparent: true });
    expect(rgbToHex('transparent')).toEqual({ hex: '#ffffff', isTransparent: true });
  });

  it('computes drag delta with optional Shift axis lock', () => {
    expect(computeDragDelta({ startX: 100, startY: 200, currentX: 142, currentY: 215 })).toEqual({
      dx: 42,
      dy: 15
    });
    expect(
      computeDragDelta({ startX: 100, startY: 200, currentX: 142, currentY: 215, shiftKey: true })
    ).toEqual({ dx: 42, dy: 0 });
    expect(
      computeDragDelta({ startX: 100, startY: 200, currentX: 110, currentY: 160, shiftKey: true })
    ).toEqual({ dx: 0, dy: -40 });
  });

  it('reads, applies non-destructive relative offset, and resets offsets cleanly', () => {
    const doc = new DOMParser().parseFromString(
      '<body><h1 id="static-el">Title</h1><div id="abs-el" style="position: absolute; left: 24px; top: 12px;">Box</div></body>',
      'text/html'
    );
    const staticEl = doc.getElementById('static-el');
    const absEl = doc.getElementById('abs-el');

    const mockStaticWin = {
      getComputedStyle: (el) => ({
        position: el.style.position || 'static',
        left: el.style.left || 'auto',
        top: el.style.top || 'auto'
      })
    };

    expect(readElementOffset(staticEl, mockStaticWin)).toEqual({
      x: 0,
      y: 0,
      position: 'static'
    });

    applyElementOffset(staticEl, { x: 30, y: -12 }, mockStaticWin);
    expect(staticEl.style.position).toBe('relative');
    expect(staticEl.style.left).toBe('30px');
    expect(staticEl.style.top).toBe('-12px');

    applyElementOffset(absEl, { x: 40, y: 18 }, mockStaticWin);
    expect(absEl.style.position).toBe('absolute');
    expect(absEl.style.left).toBe('40px');

    resetElementOffset(staticEl);
    expect(staticEl.hasAttribute('style')).toBe(false);

    resetElementOffset(absEl);
    expect(absEl.style.position).toBe('absolute');
    expect(absEl.style.left).toBe('');
    expect(absEl.style.top).toBe('');
  });

  it('computes 8-direction resize rects with Shift aspect lock and minSize clamp', () => {
    expect(
      computeResizeRect({
        startWidth: 300,
        startHeight: 150,
        startX: 10,
        startY: 20,
        dx: 120,
        dy: 40,
        direction: 'e'
      })
    ).toEqual({
      width: 420,
      height: 150,
      offsetX: 10,
      offsetY: 20,
      changeWidth: true,
      changeHeight: false,
      changeX: false,
      changeY: false
    });

    expect(
      computeResizeRect({
        startWidth: 300,
        startHeight: 150,
        startX: 10,
        startY: 20,
        dx: -80,
        dy: -30,
        direction: 'nw',
        lockAspect: true
      })
    ).toEqual({
      width: 380,
      height: 190,
      offsetX: -70,
      offsetY: -20,
      changeWidth: true,
      changeHeight: true,
      changeX: true,
      changeY: true
    });

    const clamped = computeResizeRect({
      startWidth: 40,
      startHeight: 40,
      dx: -100,
      dy: 0,
      direction: 'e',
      minSize: 24
    });
    expect(clamped.width).toBe(24);
  });

  it('applies element size across max-width, content-box, inline, and flex constraints and resets cleanly', () => {
    const doc = new DOMParser().parseFromString(
      '<body><div id="flex"><span id="inline-txt">Hi</span><h1 id="title">Heading</h1></div></body>',
      'text/html'
    );
    const flex = doc.getElementById('flex');
    const span = doc.getElementById('inline-txt');
    const title = doc.getElementById('title');

    const mockWin = {
      getComputedStyle: (el) => {
        if (el === flex) return { display: 'flex' };
        if (el === span) {
          return {
            display: 'inline',
            boxSizing: 'content-box',
            paddingLeft: '10px',
            paddingRight: '10px',
            borderLeftWidth: '2px',
            borderRightWidth: '2px',
            maxWidth: '300px'
          };
        }
        return { display: 'block', boxSizing: 'border-box', maxWidth: '340px' };
      }
    };

    applyElementSize(span, { width: 200 }, mockWin);
    expect(span.style.display).toBe('inline-block');
    expect(span.style.width).toBe('176px');
    expect(span.style.maxWidth).toBe('none');
    expect(span.style.flexShrink).toBe('0');

    applyElementSize(title, { width: 680 }, mockWin);
    expect(title.style.width).toBe('680px');
    expect(title.style.maxWidth).toBe('none');
    expect(title.style.height).toBe('');

    title.getBoundingClientRect = () => ({ width: 680, height: 120 });
    expect(readElementSize(title, mockWin)).toEqual({ width: 680, height: 120 });

    resetElementSize(title);
    expect(title.hasAttribute('style')).toBe(false);
  });

  it('detects CSS transform scale via readElementScale and inserts text element cleanly', () => {
    const doc = new DOMParser().parseFromString(
      '<body><div id="stage"><h1 id="scaled-h1">Title</h1></div></body>',
      'text/html'
    );
    const stage = doc.getElementById('stage');
    const h1 = doc.getElementById('scaled-h1');

    Object.defineProperty(stage, 'offsetWidth', { value: 1000, configurable: true });
    Object.defineProperty(stage, 'offsetHeight', { value: 500, configurable: true });
    stage.getBoundingClientRect = () => ({ width: 500, height: 250 });
    h1.getBoundingClientRect = () => ({ width: 200, height: 50 });

    expect(readElementScale(h1)).toEqual({ scaleX: 0.5, scaleY: 0.5 });
    expect(readElementSize(h1, window)).toEqual({ width: 400, height: 100 });

    const inserted = insertTextElementAfter(h1, doc);
    expect(inserted.tagName).toBe('P');
    expect(h1.nextElementSibling).toBe(inserted);
  });
});
