// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, choiceOf, resolvedTheme, resolveTheme, storedOf } from './theme';

type Listener = (e: { matches: boolean }) => void;
let systemDark = false;
let listeners: Listener[] = [];

const mockMatchMedia = () => {
  listeners = [];
  vi.stubGlobal('matchMedia', (q: string) => ({
    get matches() {
      return q.includes('dark') ? systemDark : !systemDark;
    },
    media: q,
    addEventListener: (_: string, l: Listener) => listeners.push(l),
    removeEventListener: (_: string, l: Listener) => {
      listeners = listeners.filter((x) => x !== l);
    },
  }));
  window.matchMedia = globalThis.matchMedia;
};

beforeEach(() => {
  systemDark = false;
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  mockMatchMedia();
});

describe('theme choice', () => {
  it('maps stored names to a choice', () => {
    for (const s of ['nexus', 'amethyst', 'dark']) expect(choiceOf(s)).toBe('dark');
    expect(choiceOf('light')).toBe('light');
    for (const s of [undefined, null, 'bogus']) expect(choiceOf(s)).toBe('system');
  });

  it('maps a choice to the stored value', () => {
    expect(storedOf('light')).toBe('light');
    expect(storedOf('dark')).toBe('nexus');
    expect(storedOf('system')).toBeUndefined();
  });

  it('resolves system by the OS setting', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('applyTheme', () => {
  it('shows a legacy name as dark without rewriting storage', () => {
    applyTheme('amethyst');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(resolvedTheme.value).toBe('dark');
    expect(localStorage.getItem('lifeos-theme')).toBe('amethyst');
  });

  it('follows the system when unset and clears the cache key', () => {
    localStorage.setItem('lifeos-theme', 'nexus');
    applyTheme(undefined);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('lifeos-theme')).toBeNull();
  });

  it('follows a system change while open', () => {
    applyTheme(undefined);
    systemDark = true;
    for (const l of listeners) l({ matches: true });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(resolvedTheme.value).toBe('dark');
  });

  it('ignores system changes for an explicit choice', () => {
    applyTheme('light');
    systemDark = true;
    for (const l of listeners) l({ matches: true });
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
