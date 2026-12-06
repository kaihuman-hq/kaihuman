import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { Profiler } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KanbanBoardController } from '../screens/kanban-board.js';
import type { RepoFiles } from '../screens/quick-capture.js';
import { TodoDetailController } from '../screens/todo-detail.js';
import { syncRevision } from '../sync/status.js';
import { KanbanView } from './kanban-view.js';
import { TasksView } from './tasks-view.js';
import { TodoDetailView } from './todo-detail-view.js';

afterEach(cleanup);

const PATH = '.kh/inbox.todos.md';

const port = (store: Map<string, string>, peekable: boolean) => {
  const read = vi.fn(async (p: string) => store.get(p) ?? null);
  const files: RepoFiles = {
    appFolder: () => '.kh',
    exists: (p) => store.has(p),
    todoPaths: () => [...store.keys()].filter((p) => p.endsWith('.todos.md')),
    read,
    write: async (p, c) => {
      store.set(p, c);
    },
    ...(peekable && { peek: (p: string) => store.get(p) ?? null }),
  };
  return { files, read };
};

/** Commits caused by one sync bump, once the mount has settled. */
const bump = async (
  onRender: { mock: { calls: unknown[] } },
  read: { mock: { calls: unknown[] } },
) => {
  const before = onRender.mock.calls.length;
  const readsBefore = read.mock.calls.length;
  await act(async () => {
    syncRevision.value += 1;
  });
  await waitFor(() => expect(read.mock.calls.length).toBeGreaterThan(readsBefore));
  await act(async () => {});
  return onRender.mock.calls.length - before;
};

describe.each([
  ['KanbanView', (c: KanbanBoardController) => <KanbanView controller={c} />],
  ['TasksView', (c: KanbanBoardController) => <TasksView controller={c} />],
])('%s reload', (_name, view) => {
  it('does not re-render when files are unchanged, and renders once when one changes', async () => {
    const store = new Map([[PATH, '- [ ] one\n']]);
    const { files, read } = port(store, true);
    const controller = new KanbanBoardController(files);
    const onRender = vi.fn();
    render(
      <Profiler id="p" onRender={onRender}>
        {view(controller)}
      </Profiler>,
    );
    await waitFor(() => expect(read).toHaveBeenCalled());
    await act(async () => {});

    // The revision bump itself re-renders; an unchanged reload adds nothing on top.
    const same = await bump(onRender, read);
    store.set(PATH, '- [ ] one\n- [ ] two\n');
    const changed = await bump(onRender, read);
    expect(changed).toBe(same + 1);
  });
});

describe('TodoDetailView cached first paint', () => {
  it('shows the todo in the first render when the file is in memory', () => {
    const { files } = port(new Map([[PATH, '- [ ] write tests\n']]), true);
    render(
      <TodoDetailView
        controller={new TodoDetailController(`${PATH}#0`, files)}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByLabelText('Loading todo')).toBeNull();
    expect(screen.getByTestId('todo-title')).toBeTruthy();
  });

  it('shows the spinner when the file is not in memory', () => {
    const { files } = port(new Map([[PATH, '- [ ] write tests\n']]), false);
    render(
      <TodoDetailView
        controller={new TodoDetailController(`${PATH}#0`, files)}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByLabelText('Loading todo')).toBeTruthy();
  });
});
