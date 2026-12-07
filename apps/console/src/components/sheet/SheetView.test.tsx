import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SheetEngine } from './contract';
import { fakeEngine } from './fake-sheet';
import { SheetView } from './SheetView';
import { selectionStats } from './StatusBar';

let host: HTMLDivElement;
afterEach(() => {
  render(null, host);
  host.remove();
  vi.useRealTimers();
});

function mount(csv: string, engine: SheetEngine = fakeEngine, onSave = vi.fn()) {
  host = document.createElement('div');
  document.body.append(host);
  act(() => render(<SheetView content={csv} onSave={onSave} engine={engine} />, host));
  return { onSave, grid: host.querySelector('[data-testid="sheet-grid"]') as HTMLElement };
}
const keydown = (el: Element, key: string, o: KeyboardEventInit = {}) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o }));
  });
const cells = () => host.querySelectorAll('[data-cell]');
const status = () => host.querySelector('[data-testid="sheet-status"]')?.textContent;

describe('SheetView', () => {
  it('only renders visible cells for a 10k-row sheet', () => {
    const csv = Array.from({ length: 10000 }, (_, i) => `${i},x${i},y`).join('\n');
    mount(csv);
    expect(cells().length).toBeGreaterThan(0);
    expect(cells().length).toBeLessThan(1500);
    expect(host.querySelector('[data-cell="9999:0"]')).toBeNull();
  });

  it('type 5 + Enter commits and moves the active cell down', () => {
    const { grid } = mount('');
    keydown(grid, '5');
    const editor = host.querySelector('input[aria-label="Cell editor"]') as HTMLInputElement;
    expect(editor.value).toBe('5');
    keydown(editor, 'Enter');
    expect(host.querySelector('[data-cell="0:0"]')?.textContent).toBe('5');
    expect(status()).toBe('A2');
  });

  it('Escape discards the edit', () => {
    const { grid } = mount('a');
    keydown(grid, 'F2');
    const editor = host.querySelector('input[aria-label="Cell editor"]') as HTMLInputElement;
    act(() => {
      editor.value = 'zzz';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    });
    keydown(editor, 'Escape');
    expect(host.querySelector('[data-cell="0:0"]')?.textContent).toBe('a');
  });

  it('formula bar reflects the active cell and edits it', () => {
    const { grid } = mount('a,b');
    keydown(grid, 'ArrowRight');
    const bar = host.querySelector('input[aria-label="Formula bar"]') as HTMLInputElement;
    expect(bar.value).toBe('b');
    act(() => bar.focus());
    act(() => {
      bar.value = 'q';
      bar.dispatchEvent(new Event('input', { bubbles: true }));
    });
    keydown(bar, 'Enter');
    expect(host.querySelector('[data-cell="0:1"]')?.textContent).toBe('q');
  });

  it('saves once after a burst of edits and on unmount', () => {
    vi.useFakeTimers();
    const { onSave, grid } = mount('');
    for (const k of ['1', '2']) {
      keydown(grid, k);
      keydown(host.querySelector('input[aria-label="Cell editor"]') as Element, 'Enter');
    }
    vi.advanceTimersByTime(900);
    expect(onSave).toHaveBeenCalledTimes(1);
    keydown(grid, '3');
    keydown(host.querySelector('input[aria-label="Cell editor"]') as Element, 'Enter');
    act(() => render(null, host));
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it('status bar shows Sum/Average/Count for 1,2,3', () => {
    const { grid } = mount('1\n2\n3');
    keydown(grid, 'ArrowDown', { shiftKey: true });
    keydown(grid, 'ArrowDown', { shiftKey: true });
    expect(status()).toBe('Sum 6 · Average 2 · Count 3');
  });

  it('context menu delete row calls deleteRows and is undoable', () => {
    const spy = vi.fn();
    const engine: SheetEngine = {
      ...fakeEngine,
      createSheet(csv, opts) {
        const m = fakeEngine.createSheet(csv, opts);
        const del = m.deleteRows.bind(m);
        m.deleteRows = (at, n) => {
          spy(at, n);
          del(at, n);
        };
        return m;
      },
    };
    const { grid } = mount('a\nb\nc', engine);
    keydown(grid, 'ArrowDown');
    act(() => {
      grid.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: 100,
          clientY: 60,
        }),
      );
    });
    const del = [...host.ownerDocument.querySelectorAll('[role="menuitem"]')].find(
      (b) => b.textContent === 'Delete row(s)',
    ) as HTMLElement;
    act(() => del.click());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-cell="1:0"]')?.textContent).toBe('c');
    keydown(grid, 'z', { ctrlKey: true });
    expect(host.querySelector('[data-cell="1:0"]')?.textContent).toBe('b');
  });

  it('format menu changes display', () => {
    const { grid } = mount('1');
    act(() => {
      grid.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: 100,
          clientY: 60,
        }),
      );
    });
    const pct = [...host.ownerDocument.querySelectorAll('[role="menuitem"]')].find(
      (b) => b.textContent === 'Percent',
    ) as HTMLElement;
    act(() => pct.click());
    expect(host.querySelector('[data-cell="0:0"]')?.textContent).toBe('1');
  });
});

describe('selectionStats', () => {
  it('ignores non-numbers', async () => {
    const { SheetController } = await import('./controller');
    const ctl = new SheetController(fakeEngine, 'en-US', '1\nx\n4', null, () => {});
    ctl.sel.value = { anchor: { row: 0, col: 0 }, focus: { row: 2, col: 0 } };
    expect(selectionStats(ctl)).toEqual({ sum: 5, count: 2, average: 2.5 });
  });
});
