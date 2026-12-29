import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  saveFile: vi.fn(async () => {}),
  createFile: vi.fn(async () => {}),
  updateFileContent: vi.fn(),
  ensureFresh: vi.fn(async () => {}),
  loadTree: vi.fn(async () => {}),
}));
vi.mock('@kaihuman/core', async () => {
  const { signal } = await import('@preact/signals');
  return {
    authStore: { isAuthenticated: signal(true) },
    githubFileStore: {
      ...store,
      tree: signal([
        { path: 'kh/inbox.todos.md', type: 'blob', sha: 'a', url: '' },
        { path: 'work/Acme.todos.md', type: 'blob', sha: 'b', url: '' },
        { path: 'notes/a.md', type: 'blob', sha: 'c', url: '' },
      ]),
      openFiles: signal({ 'work/Acme.todos.md': { content: '- [ ] old\n', sha: 'b', base: '' } }),
      appFolder: signal('kh'),
    },
  };
});

const { QuickProjectTodo } = await import('./QuickProjectTodo');

let host: HTMLDivElement;
const flush = () => act(() => new Promise((r) => setTimeout(r, 0)));
const q = (sel: string) => host.querySelector(sel) as HTMLInputElement | null;
const press = (key: string, target: EventTarget = document.body) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
const type = (id: string, value: string) =>
  act(() => {
    const el = q(`#${id}`) as HTMLInputElement;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const submit = async () => {
  await act(() => {
    (q('form') as unknown as HTMLFormElement).requestSubmit();
  });
  await flush();
};
const chip = (name: string) =>
  [...host.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent === name) as
    | HTMLButtonElement
    | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  act(() => render(<QuickProjectTodo />, host));
});
afterEach(() => {
  act(() => render(null, host));
  host.remove();
});

describe('QuickProjectTodo', () => {
  it('opens on i, but not while typing in a field or with a modifier', async () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    await press('i', input);
    expect(q('form')).toBeNull();
    await act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'i', metaKey: true, bubbles: true }),
      );
    });
    expect(q('form')).toBeNull();
    input.remove();
    await press('i');
    expect(q('form')).not.toBeNull();
    expect(document.activeElement?.id).toBe('quick-project-todo-text');
    await press('Escape');
    expect(q('form')).toBeNull();
  });

  it('adds to the inbox by default, then to the last project used', async () => {
    await press('i');
    type('quick-project-todo-text', 'first');
    await submit();
    expect(store.createFile).toHaveBeenCalledWith(
      'kh/inbox.todos.md',
      expect.stringContaining('- [ ] first'),
    );
    expect(host.textContent).toContain('Added to Inbox');

    await press('i');
    await act(() => chip('Acme')?.click());
    type('quick-project-todo-text', 'second');
    await submit();
    expect(store.ensureFresh).toHaveBeenCalledWith('work/Acme.todos.md');
    expect(store.updateFileContent).toHaveBeenCalledWith(
      'work/Acme.todos.md',
      expect.stringMatching(/- \[ \] old[\s\S]*- \[ \] second/),
    );
    expect(store.saveFile).toHaveBeenCalledWith('work/Acme.todos.md');

    await press('i');
    expect(q('#quick-project-todo-project')?.value).toBe('Acme');
  });

  it('creates a new project beside the last one from a typed name', async () => {
    localStorage.setItem('kh_console_recent_projects', JSON.stringify(['work/Acme.todos.md']));
    await press('i');
    type('quick-project-todo-project', 'Garden shed');
    expect(host.textContent).toContain('New project: creates work/garden-shed.todos.md');
    type('quick-project-todo-text', 'buy wood');
    await submit();
    expect(store.createFile).toHaveBeenCalledWith(
      'work/garden-shed.todos.md',
      expect.stringContaining('- [ ] buy wood'),
    );
    expect(host.textContent).toContain('Added to garden-shed');
  });

  it('picks an existing project from its typed name, ignoring case', async () => {
    await press('i');
    type('quick-project-todo-project', 'acme');
    expect(host.textContent).toContain('Adds to Acme');
  });

  it('keeps the text and shows the error when the write fails', async () => {
    store.createFile.mockRejectedValueOnce(new Error('offline'));
    await press('i');
    type('quick-project-todo-text', 'keep me');
    await submit();
    expect(q('[role="alert"]')?.textContent).toBe('offline');
    expect(q('#quick-project-todo-text')?.value).toBe('keep me');
  });
});
