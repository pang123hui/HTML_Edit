import { describe, expect, it, vi } from 'vitest';
import { HistoryStack } from '../src/core/history.js';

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
