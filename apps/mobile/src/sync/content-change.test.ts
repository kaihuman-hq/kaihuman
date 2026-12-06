import { configureCoreStorage, githubFileStore, githubProfileStore } from '@kaihuman/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileStorageAdapter } from '../adapters/mobile-storage.js';
import { watchContent } from './content-change.js';

const repo = (name: string) =>
  ({ full_name: name, default_branch: 'main' }) as unknown as NonNullable<
    typeof githubProfileStore.currentRepo.value
  >;
const todoPaths = (tree: { path: string }[]) =>
  tree.map((t) => t.path).filter((p) => p.endsWith('.todos.md'));

describe('watchContent', () => {
  let stop: (() => void) | undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    configureCoreStorage(new MobileStorageAdapter());
    githubProfileStore.currentRepo.value = repo('me/kb');
    githubFileStore.tree.value = Array.from({ length: 50 }, (_, i) => ({
      path: `.kh/${i}.todos.md`,
      type: 'blob',
      sha: 's',
    })) as never;
    githubFileStore.openFiles.value = {};
  });
  afterEach(() => {
    stop?.();
    vi.useRealTimers();
  });

  const open = (i: number, content: string, sha = 's1') => {
    githubFileStore.openFiles.value = {
      ...githubFileStore.openFiles.value,
      [`.kh/${i}.todos.md`]: { content, sha },
    };
  };

  it('fires once for 50 files opened in one tick', async () => {
    const onChange = vi.fn();
    const w = watchContent(todoPaths, onChange, { delayMs: 750 });
    stop = w.stop;
    onChange.mockClear();
    vi.advanceTimersByTime(750);
    onChange.mockClear();
    const all: Record<string, { content: string; sha: string }> = {};
    for (let i = 0; i < 50; i++) all[`.kh/${i}.todos.md`] = { content: `- [ ] ${i}`, sha: 's' };
    githubFileStore.openFiles.value = all;
    vi.advanceTimersByTime(750);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('ignores a sha-only change and fires once for a content edit', () => {
    open(0, 'a');
    const onChange = vi.fn();
    const w = watchContent(todoPaths, onChange, { delayMs: 750 });
    stop = w.stop;
    vi.advanceTimersByTime(750);
    onChange.mockClear();

    open(0, 'a', 's2');
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();

    open(0, 'b', 's3');
    vi.advanceTimersByTime(749);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('ignores unwatched paths and fires when a watched file disappears or the repo changes', () => {
    open(0, 'a');
    const onChange = vi.fn();
    stop = watchContent(todoPaths, onChange, { delayMs: 750 }).stop;
    vi.advanceTimersByTime(750);
    onChange.mockClear();

    githubFileStore.openFiles.value = {
      ...githubFileStore.openFiles.value,
      'notes.md': { content: 'x', sha: 'n' },
    };
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();

    githubFileStore.openFiles.value = {};
    vi.advanceTimersByTime(750);
    expect(onChange).toHaveBeenCalledTimes(1);

    onChange.mockClear();
    githubProfileStore.currentRepo.value = repo('me/other');
    vi.advanceTimersByTime(750);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('flush fires a pending change now; stop cancels it', () => {
    const onChange = vi.fn();
    const w = watchContent(todoPaths, onChange, { delayMs: 750 });
    stop = w.stop;
    onChange.mockClear();
    vi.advanceTimersByTime(750);
    onChange.mockClear();
    open(1, 'x');
    w.flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    w.flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    open(1, 'y');
    w.stop();
    vi.advanceTimersByTime(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('skips the debounce while `immediate` says so', () => {
    const onChange = vi.fn();
    stop = watchContent(todoPaths, onChange, { delayMs: 750, immediate: () => true }).stop;
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
