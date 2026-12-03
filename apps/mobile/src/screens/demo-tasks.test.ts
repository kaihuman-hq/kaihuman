import { buildDemoSeed } from '@kaihuman/core';
import { parseTodos, type TaskList } from '@kaihuman/formats';
import { describe, expect, it } from 'vitest';
import { TASK_VIEWS, taskSections } from './tasks.js';

const INBOX = '.kh/inbox.todos.md';

describe('demo data in the Tasks views', () => {
  // A month/year boundary proves due dates follow `now` instead of being hard-coded.
  for (const now of [new Date(2026, 10, 6, 12), new Date(2027, 0, 31, 23, 30), new Date()]) {
    it(`fills every smart view on ${now.toDateString()}`, () => {
      const lists: TaskList[] = Object.entries(buildDemoSeed(now).files)
        .filter(([path]) => path.endsWith('.todos.md'))
        .map(([path, content]) => ({ path, name: path, ...parseTodos(content) }));
      const count = (view: (typeof TASK_VIEWS)[number]) =>
        taskSections(lists, view, INBOX, now.getTime()).reduce((n, s) => n + s.entries.length, 0);
      for (const view of TASK_VIEWS) expect(count(view), view).toBeGreaterThan(0);
      // Today holds overdue and due-today items; the week adds upcoming ones.
      expect(count('week')).toBeGreaterThan(count('today'));
    });
  }
});
