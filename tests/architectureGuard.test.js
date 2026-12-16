import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = process.cwd();
const MAX_FILE_LINES = 800;

function collectFiles(dirPath, extensions) {
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('architectureGuard', () => {
  it('forbids full-body innerHTML replacement in src/ to preserve dynamic page state', () => {
    const srcFiles = collectFiles(path.join(ROOT_DIR, 'src'), ['.js']);
    const forbiddenPattern = /(?:doc|document)\.(?:body|documentElement)\.innerHTML\s*=/;

    for (const filePath of srcFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      expect(
        forbiddenPattern.test(content),
        `禁止在 ${path.relative(ROOT_DIR, filePath)} 中整树覆盖 body/documentElement.innerHTML`
      ).toBe(false);
    }
  });

  it('keeps every source, style, and test file within 800 lines', () => {
    const codeFiles = [
      ...collectFiles(path.join(ROOT_DIR, 'src'), ['.js', '.css']),
      ...collectFiles(path.join(ROOT_DIR, 'tests'), ['.js', '.mjs'])
    ];

    for (const filePath of codeFiles) {
      const lineCount = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).length;
      expect(
        lineCount,
        `${path.relative(ROOT_DIR, filePath)} 行数 (${lineCount}) 超出 ${MAX_FILE_LINES} 行上限`
      ).toBeLessThanOrEqual(MAX_FILE_LINES);
    }
  });
});
