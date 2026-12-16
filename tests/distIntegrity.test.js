import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DIST_HTML_PATH = path.resolve(process.cwd(), 'dist/index.html');

describe('distIntegrity', () => {
  it('verifies dist/index.html exists as a self-contained single-file bundle', () => {
    expect(fs.existsSync(DIST_HTML_PATH)).toBe(true);
    const stat = fs.statSync(DIST_HTML_PATH);
    expect(stat.size).toBeGreaterThan(30 * 1024);
    expect(stat.size).toBeLessThan(500 * 1024);

    const html = fs.readFileSync(DIST_HTML_PATH, 'utf8');
    expect(html.trimStart().toLowerCase().startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toMatch(/<script[^>]+src=["']\/src\//i);
    expect(html).not.toMatch(/<script[^>]+src=["']\/assets\//i);
    expect(html).not.toMatch(/<link[^>]+href=["']\/assets\//i);
    expect(html).not.toContain('data-dev-file-redirect');

    const requiredIds = [
      'btn-brand-home',
      'btn-back-home',
      'btn-prev-page',
      'btn-next-page',
      'preview-iframe',
      'empty-state',
      'paste-modal'
    ];
    for (const id of requiredIds) {
      expect(html).toContain(`id="${id}"`);
    }
  });
});
