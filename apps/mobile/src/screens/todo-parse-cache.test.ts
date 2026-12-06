import * as formats from '@kaihuman/formats';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseTodosCached, resetTodoParseCache } from './todo-parse-cache.js';

const spy = vi.spyOn(formats, 'parseTodos');
const doc = (n: number) => `# Todos\n\n- [ ] task ${n}\n`;

describe('parseTodosCached', () => {
  beforeEach(() => {
    resetTodoParseCache();
    spy.mockClear();
  });

  it('returns the same object for the same content and parses once', () => {
    const a = parseTodosCached(doc(1));
    const b = parseTodosCached(doc(1));
    expect(b).toBe(a);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('parses different content separately', () => {
    const a = parseTodosCached(doc(1));
    const b = parseTodosCached(doc(2));
    expect(b).not.toBe(a);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('evicts the oldest entry at 65', () => {
    const first = parseTodosCached(doc(0));
    for (let i = 1; i <= 64; i++) parseTodosCached(doc(i));
    spy.mockClear();
    expect(parseTodosCached(doc(0))).not.toBe(first);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('keeps a recently used entry', () => {
    const first = parseTodosCached(doc(0));
    for (let i = 1; i <= 63; i++) parseTodosCached(doc(i));
    parseTodosCached(doc(0));
    parseTodosCached(doc(64));
    expect(parseTodosCached(doc(0))).toBe(first);
  });
});
