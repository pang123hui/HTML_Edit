import { formatElementLabel, isInternalNode } from '../core/domActions.js';

/**
 * 底部 DOM 面包屑栏：展示当前选中元素从 body 到自身的层级路径，并支持点击跳转选中父级。
 * @param {object} options
 * @param {(el: Element) => void} options.onSelect
 */
export function createBreadcrumbView({ onSelect }) {
  const bar = document.getElementById('breadcrumb-bar');

  function update(selectedEl, doc) {
    bar.innerHTML = '';

    if (!doc || !doc.body || !selectedEl || !doc.body.contains(selectedEl)) {
      const hint = document.createElement('span');
      hint.className = 'breadcrumb-hint';
      hint.textContent = doc?.body
        ? '单击元素选中 · 双击文本就地编辑 · Ctrl+Z 撤销'
        : '支持拖拽 .html 文件到画布，或点击上方按钮导入源码';
      bar.appendChild(hint);
      return;
    }

    const chain = [];
    let current = selectedEl;
    while (current && current !== doc.documentElement) {
      if (!isInternalNode(current)) {
        chain.unshift(current);
      }
      if (current === doc.body) break;
      current = current.parentElement;
    }

    chain.forEach((node, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'breadcrumb-sep';
        sep.textContent = '›';
        bar.appendChild(sep);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `breadcrumb-item${node === selectedEl ? ' active' : ''}`;
      btn.textContent = node === doc.body ? 'body' : formatElementLabel(node);
      btn.disabled = node === doc.body;
      if (node !== doc.body) {
        btn.title = `选中 ${btn.textContent}`;
        btn.addEventListener('click', () => onSelect(node));
      }
      bar.appendChild(btn);
    });
  }

  return { update };
}
