/**
 * 基于 DOM 快照栈实现的撤销/重做管理器。
 * 快照结构：{ bodyHtml, bodyStyle, selectionPath, scrollTop, scrollLeft }
 */
export class HistoryStack {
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
  }

  /**
   * 用初始快照重置历史栈。
   * @param {object} snapshot
   */
  reset(snapshot) {
    this._entries = [this._cloneSnapshot(snapshot)];
    this._index = 0;
    this._emitChange();
  }

  /**
   * 清空历史栈并复位索引。
   */
  clear() {
    this._entries = [];
    this._index = -1;
    this._emitChange();
  }

  /**
   * 推入新快照；若与当前栈顶正文和样式完全一致则去重忽略。
   * @param {object} snapshot
   * @returns {boolean} 是否实际推入
   */
  push(snapshot) {
    const normalized = this._cloneSnapshot(snapshot);
    const current = this.current();
    if (
      current &&
      current.bodyHtml === normalized.bodyHtml &&
      current.bodyStyle === normalized.bodyStyle
    ) {
      return false;
    }

    if (this._index < this._entries.length - 1) {
      this._entries = this._entries.slice(0, this._index + 1);
    }

    this._entries.push(normalized);
    if (this._entries.length > this.maxDepth) {
      this._entries.shift();
    }
    this._index = this._entries.length - 1;
    this._emitChange();
    return true;
  }

  /**
   * 回退一步并返回目标快照；无法撤销时返回 null。
   * @returns {object|null}
   */
  undo() {
    if (!this.canUndo()) return null;
    this._index -= 1;
    this._emitChange();
    return this._cloneSnapshot(this._entries[this._index]);
  }

  /**
   * 前进一步并返回目标快照；无法重做时返回 null。
   * @returns {object|null}
   */
  redo() {
    if (!this.canRedo()) return null;
    this._index += 1;
    this._emitChange();
    return this._cloneSnapshot(this._entries[this._index]);
  }

  canUndo() {
    return this._index > 0;
  }

  canRedo() {
    return this._index >= 0 && this._index < this._entries.length - 1;
  }

  current() {
    if (this._index < 0 || this._index >= this._entries.length) return null;
    return this._cloneSnapshot(this._entries[this._index]);
  }

  size() {
    return this._entries.length;
  }

  index() {
    return this._index;
  }

  _cloneSnapshot(snapshot) {
    return {
      bodyHtml: snapshot?.bodyHtml ?? '',
      bodyStyle: snapshot?.bodyStyle ?? '',
      selectionPath: Array.isArray(snapshot?.selectionPath)
        ? [...snapshot.selectionPath]
        : null,
      scrollTop: Number.isFinite(snapshot?.scrollTop) ? snapshot.scrollTop : 0,
      scrollLeft: Number.isFinite(snapshot?.scrollLeft) ? snapshot.scrollLeft : 0
    };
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
