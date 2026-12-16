import { describe, expect, it } from 'vitest';
import {
  buildExportFilename,
  isFileDragEvent,
  readDroppedFile,
  readImageAsDataUrl
} from '../src/core/fileIO.js';

describe('fileIO', () => {
  it('detects file drag events accurately via isFileDragEvent', () => {
    expect(isFileDragEvent({ dataTransfer: { types: ['Files'] } })).toBe(true);
    expect(isFileDragEvent({ dataTransfer: { types: ['text/plain', 'Files'] } })).toBe(true);
    expect(isFileDragEvent({ dataTransfer: { types: ['text/plain'] } })).toBe(false);
    expect(isFileDragEvent({ dataTransfer: { types: [] } })).toBe(false);
    expect(isFileDragEvent(null)).toBe(false);
  });

  it('builds normalized export filenames without duplicating -edited suffix', () => {
    expect(buildExportFilename(null)).toBe('html-edit-export.html');
    expect(buildExportFilename('slides.html')).toBe('slides-edited.html');
    expect(buildExportFilename('slides.HTM')).toBe('slides-edited.html');
    expect(buildExportFilename('slides-edited.html')).toBe('slides-edited.html');
  });

  it('reads valid dropped HTML files and rejects invalid inputs', async () => {
    const validFile = new File(['<h1>Hello</h1>'], 'demo.html', { type: 'text/html' });
    await expect(readDroppedFile(validFile)).resolves.toEqual({
      name: 'demo.html',
      content: '<h1>Hello</h1>'
    });

    const invalidFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(readDroppedFile(invalidFile)).rejects.toThrow('不支持的文件类型');
    await expect(readDroppedFile(null)).rejects.toThrow('未检测到有效文件');
  });

  it('converts valid image files to Base64 Data URLs and rejects non-images', async () => {
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'icon.png', {
      type: 'image/png'
    });
    const dataUrl = await readImageAsDataUrl(pngFile);
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);

    const textFile = new File(['abc'], 'bad.txt', { type: 'text/plain' });
    await expect(readImageAsDataUrl(textFile)).rejects.toThrow('请选择有效的图片文件');
  });
});
