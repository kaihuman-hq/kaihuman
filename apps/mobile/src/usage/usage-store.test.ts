import { describe, expect, it, vi } from 'vitest';
import { SAVE_DELAY_MS, USAGE_STORAGE_KEY, UsageTracker } from './usage-store.js';

function setup(stored: string | null = null) {
  const items = new Map<string, string>();
  if (stored) items.set(USAGE_STORAGE_KEY, stored);
  const storage = {
    getItem: vi.fn((k: string) => items.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => void items.set(k, v)),
    removeItem: vi.fn((k: string) => void items.delete(k)),
  };
  let t = 0;
  const timers: (() => void)[] = [];
  const tracker = new UsageTracker({
    storage: () => storage,
    now: () => Date.UTC(2026, 11, 29),
    clock: () => t,
    setTimeout: (fn, ms) => {
      expect(ms).toBe(SAVE_DELAY_MS);
      timers.push(fn);
      return timers.length;
    },
    clearTimeout: () => undefined,
  });
  return {
    tracker,
    storage,
    items,
    tick: (ms: number) => {
      t += ms;
    },
    fire: () => {
      for (const f of timers.splice(0)) f();
    },
    timers,
  };
}

describe('UsageTracker', () => {
  it('reads storage lazily, then batches writes behind one timer', () => {
    const s = setup();
    expect(s.storage.getItem).not.toHaveBeenCalled();
    s.tracker.routeOpened('dashboard');
    s.tracker.routeFrame('dashboard', 30);
    s.tracker.routeOpened('board');
    expect(s.timers).toHaveLength(1);
    expect(s.storage.setItem).not.toHaveBeenCalled();
    s.fire();
    const saved = JSON.parse(s.items.get(USAGE_STORAGE_KEY) ?? '{}');
    expect(saved.views.dashboard.opens).toBe(1);
    expect(saved.views.board.opens).toBe(1);
  });

  it('books time on screen to the mode of a route and stops in the background', () => {
    const s = setup();
    // The board hub mounts (its effect runs) before the root layout sees the route.
    expect(s.tracker.modeChanged('board', 'streams')).toBeNull();
    s.tracker.routeOpened('board');
    s.tick(5_000);
    expect(s.tracker.modeChanged('board', 'tasks')).toBe('board › tasks');
    s.tick(2_000);
    s.tracker.setForeground(false);
    s.tick(60_000);
    s.tracker.setForeground(true);
    s.tick(1_000);
    const log = s.tracker.snapshot();
    expect(log.views.board?.opens).toBe(1);
    expect(log.views['board › streams']).toMatchObject({ opens: 1, shownMs: 5_000 });
    expect(log.views['board › tasks']).toMatchObject({ opens: 1, shownMs: 3_000 });
    // Going to background saves at once.
    expect(s.storage.setItem).toHaveBeenCalled();
  });

  it('counts the remembered mode again when the route comes back', () => {
    const s = setup();
    s.tracker.modeChanged('board', 'streams');
    s.tracker.routeOpened('board');
    s.tracker.routeOpened('dashboard');
    s.tracker.routeOpened('board');
    expect(s.tracker.snapshot().views['board › streams']?.opens).toBe(2);
  });

  it('never throws when storage fails', () => {
    const s = setup();
    s.storage.getItem.mockImplementation(() => {
      throw new Error('disk');
    });
    s.storage.setItem.mockImplementation(() => {
      throw new Error('disk');
    });
    expect(() => {
      s.tracker.routeOpened('board');
      s.tracker.appStarted(800);
      s.tracker.save();
      s.tracker.setForeground(false);
    }).not.toThrow();
  });

  it('resets to an empty log', () => {
    const s = setup();
    s.tracker.routeOpened('board');
    s.tracker.reset();
    expect(s.tracker.snapshot().views).toEqual({});
  });
});
