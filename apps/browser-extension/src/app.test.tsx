import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './app';

let host: HTMLDivElement;

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  const store: Record<string, unknown> = { lifeos_token: 't', lifeos_repo: 'me/kb' };
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      local: {
        get: (_keys: unknown, cb: (r: unknown) => void) => cb(store),
        set: () => {},
      },
    },
    tabs: {
      query: (_q: unknown, cb: (tabs: unknown[]) => void) =>
        cb([{ id: 1, title: 'A page', url: 'https://a.test' }]),
    },
    runtime: {
      lastError: undefined,
      connect: () => ({ disconnect: () => {} }),
      sendMessage: (message: { type: string }, respond?: (r: unknown) => void) => {
        if (message.type === 'LIST_PINNED_TAB_GROUPS') respond?.({ groups: [], activeId: null });
        else respond?.({});
      },
    },
  };
  (globalThis as unknown as { fetch: unknown }).fetch = () => new Promise(() => {});
  host = document.createElement('div');
  document.body.appendChild(host);
});

afterEach(() => {
  render(null, host);
  host.remove();
});

describe('popup', () => {
  it('has exactly one primary action', async () => {
    render(<App />, host);
    // Effects run off requestAnimationFrame, so wait for the signed-in view.
    for (let i = 0; i < 100 && !host.textContent?.includes('Add note'); i++) await tick();
    expect(host.querySelectorAll('[data-kind="primary"]')).toHaveLength(1);
    expect(host.querySelector('[data-kind="primary"]')?.textContent).toBe('Add note');
  });

  it('keeps one primary action in pinned tabs edit mode', async () => {
    render(<App />, host);
    for (let i = 0; i < 100 && !host.textContent?.includes('Add note'); i++) await tick();
    const edit = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Edit');
    edit?.click();
    for (let i = 0; i < 100 && !host.textContent?.includes('Done'); i++) await tick();
    const done = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Done');
    expect(done?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelectorAll('[data-kind="primary"]')).toHaveLength(1);
  });
});
