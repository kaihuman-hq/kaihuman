import { parseTodos, type TodoData } from '@kaihuman/formats';

const CAPACITY = 64;
const cache = new Map<string, Readonly<TodoData>>();

/**
 * Parses todo markdown once per distinct content, so an unchanged file keeps its object identity
 * across reloads (cheap change detection). Callers must not mutate the result.
 */
export const parseTodosCached = (content: string): Readonly<TodoData> => {
  const hit = cache.get(content);
  if (hit) {
    // Re-insert so Map order tracks recency.
    cache.delete(content);
    cache.set(content, hit);
    return hit;
  }
  const data = parseTodos(content);
  cache.set(content, data);
  if (cache.size > CAPACITY) cache.delete(cache.keys().next().value as string);
  return data;
};

export const resetTodoParseCache = (): void => cache.clear();
