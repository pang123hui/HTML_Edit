import { describe, expect, it, vi } from 'vitest';
import { applyEditCommand, CommandHistory, HistoryStack } from '../src/core/history.js';

const snap = (bodyHtml, bodyStyle = '', selectionPath = null) => ({
  bodyHtml,
  bodyStyle,
  selectionPath,
  scrollTop: 0,
  scrollLeft: 0
});

describe('HistoryStack', () => {
  it('supports reset, push, undo, and redo', () => {
    const onChange = vi.fn();
    const stack = new HistoryStack({ maxDepth: 10, onChange });

    stack.reset(snap('<p>v0</p>'));
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);

    stack.push(snap('<p>v1</p>', '', [0]));
    stack.push(snap('<p>v2</p>', '', [0]));
    expect(stack.size()).toBe(3);
    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);

    const prev = stack.undo();
    expect(prev.bodyHtml).toBe('<p>v1</p>');
    expect(stack.canRedo()).toBe(true);

    const first = stack.undo();
    expect(first.bodyHtml).toBe('<p>v0</p>');
    expect(stack.canUndo()).toBe(false);
    expect(stack.undo()).toBeNull();

    const next = stack.redo();
    expect(next.bodyHtml).toBe('<p>v1</p>');
    expect(onChange).toHaveBeenCalled();
  });

  it('truncates redo tail when pushing after undo', () => {
    const stack = new HistoryStack();
    stack.reset(snap('v0'));
    stack.push(snap('v1'));
    stack.push(snap('v2'));
    stack.undo();

    stack.push(snap('v1-branch'));
    expect(stack.size()).toBe(3);
    expect(stack.canRedo()).toBe(false);
    expect(stack.current().bodyHtml).toBe('v1-branch');
  });

  it('deduplicates consecutive identical bodyHtml and bodyStyle', () => {
    const stack = new HistoryStack();
    stack.reset(snap('same', 'color: red'));
    const pushed = stack.push(snap('same', 'color: red', [1]));
    expect(pushed).toBe(false);
    expect(stack.size()).toBe(1);
  });

  it('evicts oldest entry when exceeding maxDepth', () => {
    const stack = new HistoryStack({ maxDepth: 3 });
    stack.reset(snap('v0'));
    stack.push(snap('v1'));
    stack.push(snap('v2'));
    stack.push(snap('v3'));

    expect(stack.size()).toBe(3);
    expect(stack.undo().bodyHtml).toBe('v2');
    expect(stack.undo().bodyHtml).toBe('v1');
    expect(stack.undo()).toBeNull();
  });

  it('clears all snapshots and resets state on clear()', () => {
    const onChange = vi.fn();
    const stack = new HistoryStack({ onChange });
    stack.reset(snap('v0'));
    stack.push(snap('v1'));

    onChange.mockClear();
    stack.clear();

    expect(stack.size()).toBe(0);
    expect(stack.index()).toBe(-1);
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);
    expect(stack.current()).toBeNull();
    expect(onChange).toHaveBeenCalledWith({
      canUndo: false,
      canRedo: false,
      size: 0,
      index: -1
    });
  });
});

describe('CommandHistory and applyEditCommand', () => {
  it('tracks push, undo, redo, branch truncation, maxDepth eviction, and dirty state', () => {
    const onChange = vi.fn();
    const cmdHistory = new CommandHistory({ maxDepth: 2, onChange });

    expect(cmdHistory.canUndo()).toBe(false);
    expect(cmdHistory.isDirty()).toBe(false);

    cmdHistory.push({ type: 'attr', id: 1 });
    expect(cmdHistory.canUndo()).toBe(true);
    expect(cmdHistory.isDirty()).toBe(true);

    cmdHistory.markSaved();
    expect(cmdHistory.isDirty()).toBe(false);

    cmdHistory.push({ type: 'attr', id: 2 });
    expect(cmdHistory.isDirty()).toBe(true);
    expect(cmdHistory.undo().id).toBe(2);
    expect(cmdHistory.isDirty()).toBe(false);

    // 淘汰到恰好对齐保存点前界时，撤销到栈底仍可回到已保存态
    cmdHistory.push({ type: 'attr', id: 3 });
    cmdHistory.push({ type: 'attr', id: 4 });
    expect(cmdHistory.size()).toBe(2);
    expect(cmdHistory.undo().id).toBe(4);
    expect(cmdHistory.undo().id).toBe(3);
    expect(cmdHistory.undo()).toBeNull();
    expect(cmdHistory.isDirty()).toBe(false);

    // 再推入并淘汰保存点之后的命令，保存点越界失效
    cmdHistory.push({ type: 'attr', id: 5 });
    cmdHistory.push({ type: 'attr', id: 6 });
    cmdHistory.push({ type: 'attr', id: 7 });
    expect(cmdHistory.undo().id).toBe(7);
    expect(cmdHistory.undo().id).toBe(6);
    expect(cmdHistory.isDirty()).toBe(true);

    cmdHistory.clear();
    expect(cmdHistory.size()).toBe(0);
    expect(cmdHistory.index()).toBe(-1);
    expect(cmdHistory.isDirty()).toBe(false);
    expect(onChange).toHaveBeenCalled();
  });

  it('applies attr, html, move, insert, and remove commands in-place without recreating DOM nodes', () => {
    const doc = new DOMParser().parseFromString(
      '<body><div id="wrap"><p id="a">A</p><p id="b">B</p><img id="pic" alt="" /></div></body>',
      'text/html'
    );
    const wrap = doc.getElementById('wrap');
    const a = doc.getElementById('a');
    const b = doc.getElementById('b');
    const pic = doc.getElementById('pic');

    // attr: style 移除与 alt="" 空值保留
    a.setAttribute('style', 'position: relative; left: 20px;');
    const styleCmd = {
      type: 'attr',
      element: a,
      attrName: 'style',
      beforeValue: null,
      afterValue: 'position: relative; left: 20px;'
    };
    expect(applyEditCommand(styleCmd, 'undo')).toBe(a);
    expect(a.hasAttribute('style')).toBe(false);
    expect(applyEditCommand(styleCmd, 'redo')).toBe(a);
    expect(a.getAttribute('style')).toBe('position: relative; left: 20px;');

    pic.setAttribute('alt', 'chart');
    const altCmd = {
      type: 'attr',
      element: pic,
      attrName: 'alt',
      beforeValue: '',
      afterValue: 'chart'
    };
    applyEditCommand(altCmd, 'undo');
    expect(pic.getAttribute('alt')).toBe('');

    // html: 原位修改内容且保留同一元素实例
    a.innerHTML = 'A2';
    const htmlCmd = { type: 'html', element: a, beforeHtml: 'A', afterHtml: 'A2' };
    applyEditCommand(htmlCmd, 'undo');
    expect(doc.getElementById('a')).toBe(a);
    expect(a.innerHTML).toBe('A');
    applyEditCommand(htmlCmd, 'redo');
    expect(a.innerHTML).toBe('A2');

    // move: 原位调换节点顺序
    const beforeNext = b.nextSibling;
    wrap.insertBefore(b, a);
    const moveCmd = {
      type: 'move',
      element: b,
      parent: wrap,
      beforeNextSibling: beforeNext,
      afterNextSibling: b.nextSibling
    };
    applyEditCommand(moveCmd, 'undo');
    expect(Array.from(wrap.children).map((el) => el.id)).toEqual(['a', 'b', 'pic']);
    applyEditCommand(moveCmd, 'redo');
    expect(Array.from(wrap.children).map((el) => el.id)).toEqual(['b', 'a', 'pic']);

    // insert / remove: 原位插删节点
    const extra = doc.createElement('span');
    extra.id = 'extra';
    wrap.insertBefore(extra, pic);
    const insertCmd = {
      type: 'insert',
      element: extra,
      parent: wrap,
      nextSibling: pic,
      selectOnUndo: a,
      selectOnRedo: extra
    };
    expect(applyEditCommand(insertCmd, 'undo')).toBe(a);
    expect(doc.getElementById('extra')).toBeNull();
    expect(applyEditCommand(insertCmd, 'redo')).toBe(extra);
    expect(doc.getElementById('extra')).toBe(extra);

    const removeRef = extra.nextSibling;
    extra.remove();
    const removeCmd = {
      type: 'remove',
      element: extra,
      parent: wrap,
      nextSibling: removeRef,
      selectOnUndo: extra,
      selectOnRedo: null
    };
    expect(applyEditCommand(removeCmd, 'undo')).toBe(extra);
    expect(doc.getElementById('extra')).toBe(extra);
    expect(applyEditCommand(removeCmd, 'redo')).toBeNull();
    expect(doc.getElementById('extra')).toBeNull();
  });
});
