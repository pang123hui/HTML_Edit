import { describe, expect, it } from 'vitest';
import {
  applyElementOffset,
  canMoveDown,
  canMoveUp,
  computeDragDelta,
  deleteElement,
  duplicateElement,
  formatElementLabel,
  getElementPath,
  hideElement,
  isEditableTextElement,
  moveElementDown,
  moveElementUp,
  readElementOffset,
  resetElementOffset,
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

  it('hides and deletes elements', () => {
    const doc = new DOMParser().parseFromString(
      '<body><div id="one">1</div><div id="two">2</div></body>',
      'text/html'
    );
    const one = doc.getElementById('one');
    const two = doc.getElementById('two');

    hideElement(one);
    expect(one.style.display).toBe('none');

    deleteElement(two);
    expect(doc.getElementById('two')).toBeNull();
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
});
