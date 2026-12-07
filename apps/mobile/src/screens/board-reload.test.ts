import { parseTodos } from '@kaihuman/formats';
import { describe, expect, it } from 'vitest';
import { KanbanBoardController } from './kanban-board.js';
import type { RepoFiles } from './quick-capture.js';
import { TodoDetailController } from './todo-detail.js';

const INBOX = '.kh/inbox.todos.md';
const WORK = '.kh/work.todos.md';

const port = (store: Map<string, string>, peekable = false) => {
  const files: RepoFiles = {
    appFolder: () => '.kh',
    exists: (p) => store.has(p),
    todoPaths: () => [...store.keys()].filter((p) => p.endsWith('.todos.md')),
    read: async (p) => store.get(p) ?? null,
    write: async (p, c) => {
      store.set(p, c);
    },
    ...(peekable && { peek: (p: string) => store.get(p) ?? null }),
  };
  return files;
};

const seed = () =>
  new Map([
    [INBOX, '- [ ] one #a\n- [>] two\n'],
    [WORK, '- [ ] three\n'],
  ]);

describe('KanbanBoardController.load result', () => {
  it("reports 'same' when no file changed, 'changed' otherwise", async () => {
    const store = seed();
    const c = new KanbanBoardController(port(store));
    expect(await c.load()).toBe('changed');
    expect(await c.load()).toBe('same');
    store.set(WORK, '- [ ] three\n- [ ] four\n');
    expect(await c.load()).toBe('changed');
    expect(await c.load()).toBe('same');
  });

  it("reports 'changed' when a file appears or disappears", async () => {
    const store = seed();
    const c = new KanbanBoardController(port(store));
    await c.load();
    store.delete(WORK);
    expect(await c.load()).toBe('changed');
  });

  it("is 'same' after loadCached when memory matches the repo", async () => {
    const c = new KanbanBoardController(port(seed(), true));
    expect(c.loadCached()).toBe(true);
    expect(await c.load()).toBe('same');
  });

  it("an optimistic edit still reports 'changed' on the next reload", async () => {
    const c = new KanbanBoardController(port(seed()));
    await c.load();
    await c.setStatus(INBOX, 0, 'done');
    expect(await c.load()).toBe('changed');
  });
});

describe('KanbanBoardController memoisation', () => {
  it('returns the same columns and streams until data or filter change', async () => {
    const store = seed();
    const c = new KanbanBoardController(port(store));
    await c.load();
    const cols = c.columns();
    const streams = c.streams('active', 'newest');
    expect(c.columns()).toBe(cols);
    expect(c.streams('active', 'newest')).toBe(streams);
    expect(c.streams('closed', 'newest')).not.toBe(streams);

    await c.load();
    expect(c.columns()).toBe(cols);

    c.setFilter({ search: 'one' });
    const filtered = c.columns();
    expect(filtered).not.toBe(cols);
    expect(filtered.backlog).toHaveLength(1);
    expect(c.columns()).toBe(filtered);

    store.set(INBOX, '- [ ] one #a\n- [ ] extra one\n');
    await c.load();
    expect(c.columns()).not.toBe(filtered);
    expect(c.columns().backlog).toHaveLength(2);
  });

  it('recomputes after an edit and after pin', async () => {
    const c = new KanbanBoardController(port(seed()));
    await c.load();
    const before = c.columns();
    await c.setStatus(INBOX, 0, 'done');
    const after = c.columns();
    expect(after).not.toBe(before);
    expect(after.done).toHaveLength(1);
    c.pin({ itemId: `${WORK}#0` });
    expect(c.columns().backlog).toHaveLength(1);
    expect(c.columns()).not.toBe(after);
  });
});

describe('loadTodoFiles', () => {
  it('reads the files concurrently', async () => {
    const store = seed();
    let inFlight = 0;
    let peak = 0;
    const files = port(store);
    files.read = async (p) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await Promise.resolve();
      inFlight--;
      return store.get(p) ?? null;
    };
    const c = new KanbanBoardController(files);
    await c.load();
    expect(peak).toBeGreaterThan(1);
    expect(c.paths).toEqual([INBOX, WORK]);
  });
});

describe('TodoDetailController.loadCached', () => {
  it('is ready synchronously when the file is in memory', () => {
    const c = new TodoDetailController(`${INBOX}#1`, port(seed(), true));
    expect(c.loadCached()).toBe(true);
    expect(c.state.kind).toBe('ready');
    if (c.state.kind === 'ready') {
      expect(c.state.item.text).toBe('two');
      expect(c.state.tagSuggestions).toEqual(['a']);
    }
  });

  it('stays loading when the file is not in memory or there is no peek', () => {
    expect(new TodoDetailController(`${INBOX}#0`, port(seed())).loadCached()).toBe(false);
    const store = seed();
    const files = port(store, true);
    files.peek = (p) => (p === WORK ? (store.get(p) ?? null) : null);
    const c = new TodoDetailController(`${INBOX}#0`, files);
    expect(c.loadCached()).toBe(false);
    expect(c.state.kind).toBe('loading');
  });

  it('edits still work after a cached paint', async () => {
    const store = seed();
    const c = new TodoDetailController(`${INBOX}#0`, port(store, true));
    c.loadCached();
    await c.setStatus('done');
    expect(parseTodos(store.get(INBOX) ?? '').items[0]?.status).toBe('done');
  });
});
