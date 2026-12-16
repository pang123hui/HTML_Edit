/**
 * 基于原位 DOM 增量命令栈的撤销/重做管理器（不重写 body.innerHTML，保留页面脚本状态与动画）。
 */
export class CommandHistory {
  /**
   * @param {object} [options]
   * @param {number} [options.maxDepth=50]
   * @param {((state: { canUndo: boolean, canRedo: boolean, size: number, index: number }) => void)|null} [options.onChange=null]
   */
  constructor({ maxDepth = 50, onChange = null } = {}) {
    this.maxDepth = Math.max(1, maxDepth);
    this.onChange = typeof onChange === 'function' ? onChange : null;
    this._entries = [];
    this._index = -1;
    this._savedIndex = -1;
  }

  /**
   * 推入一条增量编辑命令，必要时截断重做分支或淘汰最早命令。
   * @param {object} command
   * @returns {boolean}
   */
  push(command) {
    if (!command) return false;
    if (this._index < this._entries.length - 1) {
      this._entries = this._entries.slice(0, this._index + 1);
      if (this._savedIndex > this._index) {
        this._savedIndex = -2;
      }
    }

    this._entries.push(command);
    if (this._entries.length > this.maxDepth) {
      this._entries.shift();
      if (this._savedIndex >= -1) {
        this._savedIndex -= 1;
        if (this._savedIndex < -1) this._savedIndex = -2;
      }
    }
    this._index = this._entries.length - 1;
    this._emitChange();
    return true;
  }

  undo() {
    if (!this.canUndo()) return null;
    const command = this._entries[this._index];
    this._index -= 1;
    this._emitChange();
    return command;
  }

  redo() {
    if (!this.canRedo()) return null;
    this._index += 1;
    const command = this._entries[this._index];
    this._emitChange();
    return command;
  }

  clear() {
    this._entries = [];
    this._index = -1;
    this._savedIndex = -1;
    this._emitChange();
  }

  markSaved() {
    this._savedIndex = this._index;
  }

  isDirty() {
    return this._index !== this._savedIndex;
  }

  canUndo() {
    return this._index >= 0;
  }

  canRedo() {
    return this._index < this._entries.length - 1;
  }

  size() {
    return this._entries.length;
  }

  index() {
    return this._index;
  }

  _emitChange() {
    if (this.onChange) {
      this.onChange({
        canUndo: this.canUndo(),
        canRedo: this.canRedo(),
        size: this.size(),
        index: this.index()
      });
    }
  }
}

function resolveCommandSelection(cmd, isUndo, fallbackEl) {
  if (isUndo && Object.prototype.hasOwnProperty.call(cmd, 'selectOnUndo')) {
    return cmd.selectOnUndo;
  }
  if (!isUndo && Object.prototype.hasOwnProperty.call(cmd, 'selectOnRedo')) {
    return cmd.selectOnRedo;
  }
  return fallbackEl;
}

/**
 * 原位执行单条编辑命令的撤销或重做，返回操作后应选中的目标元素。
 * @param {object} cmd
 * @param {'undo'|'redo'} direction
 * @returns {Element|null}
 */
export function applyEditCommand(cmd, direction) {
  if (!cmd) return null;
  const isUndo = direction === 'undo';

  if (cmd.type === 'attr') {
    const val = isUndo ? cmd.beforeValue : cmd.afterValue;
    if (val === null || val === undefined || (cmd.attrName === 'style' && val === '')) {
      cmd.element.removeAttribute(cmd.attrName);
    } else {
      cmd.element.setAttribute(cmd.attrName, val);
    }
    return resolveCommandSelection(cmd, isUndo, cmd.element);
  }

  if (cmd.type === 'html') {
    cmd.element.innerHTML = isUndo ? cmd.beforeHtml : cmd.afterHtml;
    return resolveCommandSelection(cmd, isUndo, cmd.element);
  }

  if (cmd.type === 'move') {
    const ref = isUndo ? cmd.beforeNextSibling : cmd.afterNextSibling;
    cmd.parent.insertBefore(cmd.element, ref || null);
    return cmd.element;
  }

  if (cmd.type === 'insert') {
    if (isUndo) {
      cmd.element.remove();
      return resolveCommandSelection(cmd, true, null);
    }
    cmd.parent.insertBefore(cmd.element, cmd.nextSibling || null);
    return resolveCommandSelection(cmd, false, cmd.element);
  }

  if (cmd.type === 'remove') {
    if (isUndo) {
      cmd.parent.insertBefore(cmd.element, cmd.nextSibling || null);
      return resolveCommandSelection(cmd, true, cmd.element);
    }
    cmd.element.remove();
    return resolveCommandSelection(cmd, false, null);
  }

  return null;
}
