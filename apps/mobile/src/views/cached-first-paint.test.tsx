import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Profiler, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type ContentFiles,
  FileEditorController,
  type PasswordPort,
} from '../screens/file-editor-screen.js';
import { KnowledgeScreenController } from '../screens/knowledge-screen.js';
import { WikiScreenController } from '../screens/wiki-screen.js';
import { syncRevision } from '../sync/status.js';
import { FileEditorView } from './file-editor-view.js';
import { KnowledgeView } from './knowledge-view.js';
import { WikiPageView, WikiView } from './wiki-view.js';

vi.mock('expo-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  // biome-ignore lint/correctness/useExhaustiveDependencies: stands in for the real hook
  useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
}));

afterEach(cleanup);

const passwords: PasswordPort = {
  getPassword: () => undefined,
  setPassword: () => {},
  clearPassword: () => {},
};

/** A file port whose `peek` answers from `cached` and whose `read` can be held back. */
const fake = (disk: Record<string, string>, cached: Record<string, string>) => {
  const gate = { hold: null as Promise<void> | null };
  const reads = vi.fn();
  const files = {
    tree: () => Object.keys(disk).map((path) => ({ path, type: 'blob' })),
    refresh: async () => {},
    peek: (p: string) => cached[p] ?? null,
    read: async (p: string) => {
      reads(p);
      await gate.hold;
      return disk[p] as string;
    },
    write: async () => {},
  } as unknown as ContentFiles;
  return { files, gate, reads, disk };
};

const counted = (node: React.ReactNode) => {
  const onRender = vi.fn();
  return {
    onRender,
    ui: (
      <Profiler id="p" onRender={onRender}>
        {node}
      </Profiler>
    ),
  };
};

/** Commits caused by one sync bump, once the mount has settled. */
const bump = async (
  onRender: { mock: { calls: unknown[] } },
  reads: { mock: { calls: unknown[] } },
) => {
  const before = onRender.mock.calls.length;
  const readsBefore = reads.mock.calls.length;
  await act(async () => {
    syncRevision.value += 1;
  });
  await waitFor(() => expect(reads.mock.calls.length).toBeGreaterThan(readsBefore));
  await act(async () => {});
  return onRender.mock.calls.length - before;
};

describe('FileEditorView cached first paint', () => {
  const OPENING = 'Opening file';

  it('shows cached content in the first render, without the spinner', () => {
    const { files } = fake({ 'n.md': 'hello' }, { 'n.md': 'hello' });
    const controller = new FileEditorController({ files, passwords });
    render(<FileEditorView controller={controller} path="n.md" mode="source" />);
    expect(screen.queryByLabelText(OPENING)).toBeNull();
    expect((screen.getByLabelText('Content') as HTMLTextAreaElement).value).toBe('hello');
  });

  it('shows the spinner when nothing is cached', async () => {
    const { files } = fake({ 'n.md': 'hello' }, {});
    const controller = new FileEditorController({ files, passwords });
    render(<FileEditorView controller={controller} path="n.md" mode="source" />);
    expect(screen.getByLabelText(OPENING)).toBeTruthy();
    await screen.findByLabelText('Content');
  });

  it('does not re-render when revalidation finds the same content', async () => {
    const { files, reads, disk } = fake({ 'n.md': 'hello' }, { 'n.md': 'hello' });
    const controller = new FileEditorController({ files, passwords });
    const { ui, onRender } = counted(
      <FileEditorView controller={controller} path="n.md" mode="source" />,
    );
    render(ui);
    await waitFor(() => expect(reads).toHaveBeenCalled());
    await act(async () => {});
    const same = await bump(onRender, reads);
    disk['n.md'] = 'changed';
    const changed = await bump(onRender, reads);
    expect(changed).toBeGreaterThan(same);
  });

  it('swaps in newer content when the revalidation differs', async () => {
    const { files, disk } = fake({ 'n.md': 'new' }, { 'n.md': 'old' });
    const controller = new FileEditorController({ files, passwords });
    render(<FileEditorView controller={controller} path="n.md" mode="source" />);
    expect((screen.getByLabelText('Content') as HTMLTextAreaElement).value).toBe('old');
    await waitFor(() =>
      expect((screen.getByLabelText('Content') as HTMLTextAreaElement).value).toBe('new'),
    );
    expect(disk['n.md']).toBe('new');
  });

  it('keeps what the user typed when a late revalidation arrives (regression)', async () => {
    const { files, gate, reads } = fake({ 'n.md': 'remote' }, { 'n.md': 'cached' });
    const controller = new FileEditorController({ files, passwords });
    let release = () => {};
    gate.hold = new Promise<void>((r) => {
      release = r;
    });
    render(<FileEditorView controller={controller} path="n.md" mode="source" />);
    await waitFor(() => expect(reads).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('Content'), { target: { value: 'typed' } });
    await act(async () => {
      release();
    });
    await act(async () => {});
    expect((screen.getByLabelText('Content') as HTMLTextAreaElement).value).toBe('typed');
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });
});

const wikiPage = (title: string, body = 'text') => `---\ntitle: ${title}\n---\n\n${body}\n`;

describe('WikiPageView cached first paint', () => {
  const path = '.kh/wiki/a.md';

  it('renders the page in the first render when cached', () => {
    const { files } = fake({ [path]: wikiPage('Alpha') }, { [path]: wikiPage('Alpha') });
    render(<WikiPageView controller={new WikiScreenController({ files })} path={path} />);
    expect(screen.getByTestId('wiki-page')).toBeTruthy();
  });

  it('shows the spinner when the page is not cached', async () => {
    const { files } = fake({ [path]: wikiPage('Alpha') }, {});
    render(<WikiPageView controller={new WikiScreenController({ files })} path={path} />);
    expect(screen.queryByTestId('wiki-page')).toBeNull();
    await screen.findByTestId('wiki-page');
  });

  it('does not re-render on a reload with equal content, and parses once per change', async () => {
    const page = wikiPage('Alpha');
    const { files, reads, disk } = fake({ [path]: page }, { [path]: page });
    const controller = new WikiScreenController({ files });
    const render1 = vi.spyOn(controller, 'render');
    const { ui, onRender } = counted(<WikiPageView controller={controller} path={path} />);
    render(ui);
    await waitFor(() => expect(reads).toHaveBeenCalled());
    await act(async () => {});
    const parsed = render1.mock.calls.length;
    expect(parsed).toBe(1);
    const same = await bump(onRender, reads);
    expect(render1.mock.calls.length).toBe(parsed);
    disk[path] = wikiPage('Beta');
    const changed = await bump(onRender, reads);
    expect(changed).toBeGreaterThan(same);
    expect(render1.mock.calls.length).toBe(parsed + 1);
  });
});

describe('WikiView and KnowledgeView cached first paint', () => {
  it('lists cached wiki pages in the first render', () => {
    const p = '.kh/wiki/a.md';
    const { files } = fake({ [p]: wikiPage('Alpha') }, { [p]: wikiPage('Alpha') });
    render(<WikiView controller={new WikiScreenController({ files })} />);
    expect(screen.getByText('Alpha')).toBeTruthy();
  });

  it('shows cached note titles in the first render and ignores an unchanged reload', async () => {
    const p = '.kh/raw/1-x.md';
    const note = '---\ntitle: "Captured"\n---\n\nbody\n';
    const { files, reads, disk } = fake({ [p]: note }, { [p]: note });
    const controller = new KnowledgeScreenController({ files });
    const { ui, onRender } = counted(<KnowledgeView controller={controller} />);
    render(ui);
    expect(screen.getByText('Captured')).toBeTruthy();
    await waitFor(() => expect(reads).toHaveBeenCalled());
    await act(async () => {});
    const same = await bump(onRender, reads);
    disk[p] = note.replace('Captured', 'Renamed');
    const changed = await bump(onRender, reads);
    expect(changed).toBeGreaterThan(same);
  });
});
