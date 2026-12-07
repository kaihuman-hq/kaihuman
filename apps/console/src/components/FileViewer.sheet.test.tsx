import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const files: { value: Record<string, { content: string }> } = { value: {} };
  return {
    files,
    tree: [] as { path: string }[],
    store: {
      openFile: vi.fn(async (_p: string) => {}),
      updateFileContent: vi.fn(),
      saveFile: vi.fn(async () => {}),
      createFile: vi.fn(async () => {}),
      tree: { peek: () => [] as { path: string }[] },
      openFiles: {
        get value() {
          return files.value;
        },
        peek: () => files.value,
      },
    },
    wrapperSave: vi.fn(),
  };
});
vi.mock('@kaihuman/core', () => ({
  Logger: class {
    debug() {}
    error() {}
  },
  githubFileStore: h.store,
}));
vi.mock('@kaihuman/ui', () => ({
  // Stands in for the real wrapper: decrypts to a fixed CSV and passes its save handler down.
  EncryptedTileWrapper: ({
    children,
  }: {
    children: (c: string, s: (v: string) => void) => unknown;
  }) => children('a,b\n1,2', h.wrapperSave),
}));
vi.mock('./editor/CodeMirrorEditor', () => ({
  CodeMirrorEditor: () => <div data-testid="editor" />,
}));

const { FileViewer } = await import('./FileViewer');

let host: HTMLDivElement;
const grid = () => host.querySelector('[data-testid="sheet-grid"]') as HTMLElement | null;
const sleep = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
// The sheet is a lazy chunk, so wait for it to resolve.
const mount = async (el: preact.VNode) => {
  act(() => render(el, host));
  for (let i = 0; i < 100 && !grid(); i++) await sleep(20);
};
const flushSave = () => sleep(1100); // the controller debounces saves
const press = (el: Element | null, k: string) =>
  act(() => {
    el?.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  });
const typeAndCommit = (text: string) => {
  press(grid(), text);
  press(host.querySelector('input[aria-label="Cell editor"]'), 'Enter');
};

beforeEach(() => {
  for (const f of Object.values(h.store)) if (vi.isMockFunction(f)) f.mockClear();
  h.wrapperSave.mockClear();
  h.store.tree.peek = () => [];
  h.files.value = {};
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(() => {
  act(() => render(null, host));
  host.remove();
});

describe('FileViewer sheets', () => {
  it('renders the grid for x.sheet.csv and loads the sidecar when it exists', async () => {
    h.store.tree.peek = () => [{ path: 'x.sheet.json' }];
    h.files.value = {
      'x.sheet.csv': { content: 'a,b\n1,2' },
      'x.sheet.json': { content: '{"v":1}' },
    };
    await mount(<FileViewer path="x.sheet.csv" />);
    expect(grid()).not.toBeNull();
    expect(h.store.openFile).toHaveBeenCalledWith('x.sheet.json');
  });

  it('treats a missing sidecar as no meta and does not try to open it', async () => {
    h.files.value = { 'X.SHEET.CSV': { content: 'a,b' } };
    await mount(<FileViewer path="X.SHEET.CSV" />);
    expect(grid()).not.toBeNull();
    expect(h.store.openFile).not.toHaveBeenCalledWith('X.SHEET.json');
  });

  it('saves a plain sheet through the file store (no sidecar without meta)', async () => {
    h.files.value = { 'x.sheet.csv': { content: 'a,b' } };
    await mount(<FileViewer path="x.sheet.csv" />);
    typeAndCommit('5');
    await flushSave();
    expect(h.store.updateFileContent).toHaveBeenCalledWith(
      'x.sheet.csv',
      expect.stringContaining('5'),
    );
    expect(h.store.saveFile).toHaveBeenCalledWith('x.sheet.csv');
    expect(h.store.createFile).not.toHaveBeenCalled();
  });

  it('saves a decrypted .sheet.csv.enc only through onSaveOverride, never a sidecar', async () => {
    const onSave = vi.fn();
    await mount(
      <FileViewer path="x.sheet.csv.enc" contentOverride={'a,b\n1,2'} onSaveOverride={onSave} />,
    );
    expect(grid()).not.toBeNull();
    typeAndCommit('5');
    await flushSave();
    expect(onSave).toHaveBeenCalled();
    expect(onSave.mock.calls[0]?.[0]).toContain('5');
    expect(h.store.updateFileContent).not.toHaveBeenCalled();
    expect(h.store.createFile).not.toHaveBeenCalled();
    expect(h.store.saveFile).not.toHaveBeenCalled();
    expect(h.store.openFile).not.toHaveBeenCalled();
  });

  it('uses the wrapper save for an encrypted file opened without an override', async () => {
    await mount(<FileViewer path="x.sheet.csv.enc" />);
    typeAndCommit('7');
    await flushSave();
    expect(h.wrapperSave).toHaveBeenCalled();
    expect(h.store.createFile).not.toHaveBeenCalled();
    expect(h.store.updateFileContent).not.toHaveBeenCalled();
  });

  it('treats an upper-case .ENC sheet path as encrypted', async () => {
    await mount(<FileViewer path="x.sheet.csv.ENC" />);
    typeAndCommit('7');
    await flushSave();
    expect(h.wrapperSave).toHaveBeenCalled();
    expect(h.store.saveFile).not.toHaveBeenCalled();
  });

  it('toggles to the source editor', async () => {
    h.files.value = { 'x.sheet.csv': { content: 'a' } };
    await mount(<FileViewer path="x.sheet.csv" />);
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'View source');
    await act(async () => btn?.click());
    expect(host.querySelector('[data-testid="editor"]')).not.toBeNull();
    expect(grid()).toBeNull();
  });
});
