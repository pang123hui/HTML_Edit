import { describe, expect, it } from 'vitest';
import {
  EDITING_ATTR,
  INTERNAL_ATTR,
  ORIG_CE_ATTR,
  serializeCleanDocument,
  serializeDoctype
} from '../src/core/serializer.js';

function createDomFromHtml(html) {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('serializer', () => {
  it('serializes HTML5 doctype and handles null', () => {
    const doc = document.implementation.createHTMLDocument('Test');
    expect(serializeDoctype(doc.doctype)).toBe('<!DOCTYPE html>');
    expect(serializeDoctype(null)).toBe('');
  });

  it('strips internal elements, htmledit-* classes, data-htmledit-* attrs, and injected contenteditable without mutating live DOM', () => {
    const html = `<!DOCTYPE html>
      <html>
        <head>
          <style ${INTERNAL_ATTR}="true">body { cursor: default; }</style>
        </head>
        <body class="deck htmledit-edit-mode">
          <h1 id="title" class="hero htmledit-selected" contenteditable="true" ${EDITING_ATTR}="true" style="color: red;">Hello</h1>
          <p class="htmledit-selected" style="   ">Clean me</p>
        </body>
      </html>`;
    const doc = createDomFromHtml(html);

    const output = serializeCleanDocument(doc);

    expect(output.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(output).not.toContain(INTERNAL_ATTR);
    expect(output).not.toContain('htmledit-edit-mode');
    expect(output).not.toContain('htmledit-selected');
    expect(output).not.toContain(EDITING_ATTR);
    expect(output).not.toContain('contenteditable');
    expect(output).toContain('class="deck"');
    expect(output).toContain('class="hero"');
    expect(output).toContain('style="color: red;"');
    expect(output).toContain('<p>Clean me</p>');

    // 确认未污染实时预览 DOM
    expect(doc.querySelector(`[${INTERNAL_ATTR}]`)).not.toBeNull();
    expect(doc.body.classList.contains('htmledit-edit-mode')).toBe(true);
    expect(doc.getElementById('title').getAttribute('contenteditable')).toBe('true');
  });

  it('restores pre-existing contenteditable from data-htmledit-orig-ce', () => {
    const doc = createDomFromHtml(`
      <!DOCTYPE html>
      <html>
        <body>
          <div id="note" contenteditable="true" ${ORIG_CE_ATTR}="plaintext-only" ${EDITING_ATTR}="true">Note</div>
        </body>
      </html>
    `);

    const output = serializeCleanDocument(doc);
    expect(output).toContain('contenteditable="plaintext-only"');
    expect(output).not.toContain(ORIG_CE_ATTR);
    expect(output).not.toContain(EDITING_ATTR);
  });

  it('preserves native contenteditable when not actively edited by HTML_Edit', () => {
    const doc = createDomFromHtml(`
      <!DOCTYPE html>
      <html>
        <body>
          <div id="native-ce" contenteditable="true">User Editable</div>
          <div id="native-plain" contenteditable="plaintext-only">Plain</div>
        </body>
      </html>
    `);

    const output = serializeCleanDocument(doc);
    expect(output).toContain('<div id="native-ce" contenteditable="true">User Editable</div>');
    expect(output).toContain('<div id="native-plain" contenteditable="plaintext-only">Plain</div>');
  });
});
