const HTML_FILE_ACCEPT = '.html,.htm,text/html';

/**
 * 检测浏览器是否支持 File System Access API。
 * @returns {boolean}
 */
export function supportsFileSystemAccess() {
  return typeof window.showOpenFilePicker === 'function';
}

/**
 * 通过传统 <input type="file"> + FileReader 读取本地 HTML 文件。
 * @returns {Promise<{ name: string, content: string, handle: null }|null>}
 */
function openHtmlViaInputFallback() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = HTML_FILE_ACCEPT;

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        resolve({ name: file.name, content: String(reader.result || ''), handle: null });
      };
      reader.onerror = () => {
        reject(new Error(`读取文件 "${file.name}" 失败。`));
      };
      reader.readAsText(file, 'utf-8');
    });

    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/**
 * 打开本地 HTML 文件（支持 File System Access API 并自动降级）。
 * @returns {Promise<{ name: string, content: string, handle: FileSystemFileHandle|null }|null>}
 */
export async function openHtmlFile() {
  if (supportsFileSystemAccess()) {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'HTML 文件',
            accept: { 'text/html': ['.html', '.htm'] }
          }
        ]
      });
      if (!handle) return null;
      const file = await handle.getFile();
      const content = await file.text();
      return { name: file.name, content, handle };
    } catch (error) {
      if (error && error.name === 'AbortError') {
        return null;
      }
      throw new Error(`打开文件失败：${error?.message || '未知错误'}`);
    }
  }
  return openHtmlViaInputFallback();
}

/**
 * 检测拖拽事件是否携带外部文件（避免页面内普通文本拖拽误触发）。
 * @param {DragEvent|null} event
 * @returns {boolean}
 */
export function isFileDragEvent(event) {
  const types = event?.dataTransfer?.types;
  if (!types) return false;
  return Array.from(types).includes('Files');
}

/**
 * 读取拖拽传入的 File 对象内容。
 * @param {File} file
 * @returns {Promise<{ name: string, content: string }>}
 */
export function readDroppedFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('未检测到有效文件。'));
      return;
    }
    const isHtml =
      /\.html?$/i.test(file.name) ||
      file.type === 'text/html' ||
      file.type === '';
    if (!isHtml) {
      reject(new Error(`不支持的文件类型 "${file.name}"，请传入 .html 或 .htm 文件。`));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      resolve({ name: file.name, content: String(reader.result || '') });
    };
    reader.onerror = () => {
      reject(new Error(`读取文件 "${file.name}" 失败。`));
    };
    reader.readAsText(file, 'utf-8');
  });
}

/**
 * 读取本地图片文件并转为 Base64 Data URL，用于单文件内嵌。
 * @param {File} file
 * @returns {Promise<string>}
 */
export function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('请选择有效的图片文件（PNG/JPG/SVG/WebP 等）。'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve(String(reader.result || ''));
    };
    reader.onerror = () => {
      reject(new Error(`读取图片 "${file.name}" 失败。`));
    };
    reader.readAsDataURL(file);
  });
}

/**
 * 使用 File System Access API 直接覆盖写回原文件。
 * @param {FileSystemFileHandle} handle
 * @param {string} html
 */
export async function saveToFileHandle(handle, html) {
  if (!handle) {
    throw new Error('当前文档没有关联的本地文件句柄。');
  }
  if (typeof handle.queryPermission === 'function') {
    let permission = await handle.queryPermission({ mode: 'readwrite' });
    if (permission !== 'granted' && typeof handle.requestPermission === 'function') {
      permission = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (permission !== 'granted') {
      throw new Error('未获得写入原文件的权限。');
    }
  }
  const writable = await handle.createWritable();
  try {
    await writable.write(html);
  } finally {
    await writable.close();
  }
}

/**
 * 生成规范化的导出文件名，避免重复追加 -edited 后缀。
 * @param {string|null} originalName
 * @returns {string}
 */
export function buildExportFilename(originalName) {
  if (!originalName) return 'html-edit-export.html';
  const stripped = originalName.replace(/\.html?$/i, '');
  if (stripped.endsWith('-edited')) {
    return `${stripped}.html`;
  }
  return `${stripped}-edited.html`;
}

/**
 * 将纯净 HTML 字符串通过 Blob 触发浏览器下载。
 * @param {string} html
 * @param {string} filename
 */
export function downloadHtmlFile(html, filename) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename || 'html-edit-export.html';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
