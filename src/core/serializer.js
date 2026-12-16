export const INTERNAL_ATTR = 'data-htmledit-internal';
export const ORIG_CE_ATTR = 'data-htmledit-orig-ce';
export const EDITING_ATTR = 'data-htmledit-editing';
export const ATTR_PREFIX = 'data-htmledit-';
export const CLASS_PREFIX = 'htmledit-';

/**
 * 序列化 DocumentType 节点，保留 HTML5 或传统声明。
 * @param {DocumentType|null} doctype
 * @returns {string}
 */
export function serializeDoctype(doctype) {
  if (!doctype) return '';
  let result = `<!DOCTYPE ${doctype.name}`;
  if (doctype.publicId) {
    result += ` PUBLIC "${doctype.publicId}"`;
  }
  if (doctype.systemId) {
    result += doctype.publicId ? ` "${doctype.systemId}"` : ` SYSTEM "${doctype.systemId}"`;
  }
  return `${result}>`;
}

/**
 * 清理单个元素上的编辑器残留属性与类名（在克隆树上操作）。
 * @param {Element} el
 */
function cleanSingleElement(el) {
  if (el.hasAttribute(ORIG_CE_ATTR)) {
    const originalCe = el.getAttribute(ORIG_CE_ATTR);
    if (originalCe !== null) {
      el.setAttribute('contenteditable', originalCe);
    }
  } else if (el.hasAttribute('contenteditable')) {
    el.removeAttribute('contenteditable');
  }

  for (const attr of Array.from(el.attributes)) {
    if (attr.name.startsWith(ATTR_PREFIX)) {
      el.removeAttribute(attr.name);
    }
  }

  if (el.hasAttribute('class')) {
    const remaining = Array.from(el.classList).filter((cls) => !cls.startsWith(CLASS_PREFIX));
    if (remaining.length > 0) {
      el.setAttribute('class', remaining.join(' '));
    } else {
      el.removeAttribute('class');
    }
  }

  if (el.hasAttribute('style') && el.getAttribute('style').trim() === '') {
    el.removeAttribute('style');
  }
}

/**
 * 移除编辑器注入的内部节点与全部辅助属性、类名。
 * 必须传入已克隆的 DOM 树，避免污染实时预览 DOM。
 * @param {Element} root
 * @returns {Element}
 */
export function cleanElementTree(root) {
  if (!root) return root;

  const internalNodes = root.querySelectorAll(`[${INTERNAL_ATTR}]`);
  for (const node of internalNodes) {
    node.remove();
  }

  cleanSingleElement(root);
  const descendants = root.querySelectorAll('*');
  for (const el of descendants) {
    cleanSingleElement(el);
  }
  return root;
}

/**
 * 从 Document 克隆并序列化纯净的单文件 HTML 字符串。
 * @param {Document} doc
 * @returns {string}
 */
export function serializeCleanDocument(doc) {
  if (!doc || !doc.documentElement) {
    throw new Error('无法序列化：无效的文档对象。');
  }
  const clonedHtml = doc.documentElement.cloneNode(true);
  cleanElementTree(clonedHtml);
  const doctypeStr = serializeDoctype(doc.doctype);
  const htmlStr = clonedHtml.outerHTML;
  return doctypeStr ? `${doctypeStr}\n${htmlStr}` : htmlStr;
}

/**
 * 提取纯净的 body.innerHTML，用于快速构建撤销/重做快照。
 * @param {Document} doc
 * @returns {string}
 */
export function serializeCleanBodyHtml(doc) {
  if (!doc || !doc.body) {
    throw new Error('无法提取正文：文档缺少 body 节点。');
  }
  const clonedBody = doc.body.cloneNode(true);
  cleanElementTree(clonedBody);
  return clonedBody.innerHTML;
}
