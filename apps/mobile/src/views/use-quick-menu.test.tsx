import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const spies = vi.hoisted(() => ({
  loadUsage: vi.fn(),
  saveUsage: vi.fn(),
  glance: vi.fn(() => null),
  perform: vi.fn(),
}));

vi.mock('../screens/file-editor-screen.js', () => ({ githubContentFiles: {} }));
vi.mock('../screens/loaded-tiles.js', () => ({
  updateLoadedTile: vi.fn(),
  useLoadedTiles: () => [{ path: 'a.habits.csv', content: 'x' }],
}));
vi.mock('./glance-for-file.js', () => ({ glanceForFile: spies.glance }));
vi.mock('../screens/quick-menu.js', async (orig) => ({
  ...(await orig<typeof import('../screens/quick-menu.js')>()),
  loadUsage: spies.loadUsage,
  saveUsage: spies.saveUsage,
  performQuickAction: spies.perform,
}));

import { CAPTURE_ACTIONS, emptyUsage, type QuickMenuAction } from '../screens/quick-menu.js';
import { useQuickMenu } from './use-quick-menu.js';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const setup = () => {
  spies.loadUsage.mockImplementation((now: Date) => emptyUsage(now));
  return renderHook(() => useQuickMenu(vi.fn()));
};

describe('useQuickMenu laziness', () => {
  it('reads no storage and computes no glances at mount', () => {
    setup();
    expect(spies.loadUsage).not.toHaveBeenCalled();
    expect(spies.glance).not.toHaveBeenCalled();
  });

  it('reads storage and builds glances once on first open', () => {
    const { result } = setup();
    act(() => result.current.toggle());
    expect(spies.loadUsage).toHaveBeenCalledTimes(1);
    expect(spies.glance).toHaveBeenCalledTimes(1);
    act(() => result.current.toggle());
    act(() => result.current.toggle());
    expect(spies.loadUsage).toHaveBeenCalledTimes(1);
  });

  it('writes usage once per selection', async () => {
    spies.perform.mockResolvedValue({ kind: 'navigated' });
    const { result } = setup();
    act(() => result.current.toggle());
    await act(async () => result.current.menu.onRun(CAPTURE_ACTIONS.at(0) as QuickMenuAction));
    expect(spies.saveUsage).toHaveBeenCalledTimes(1);
  });
});
