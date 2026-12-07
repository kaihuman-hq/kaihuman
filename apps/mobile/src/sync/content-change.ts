import { githubFileStore, githubProfileStore } from '@kaihuman/core';
import { effect } from '@preact/signals';

type Tree = (typeof githubFileStore.tree)['value'];

export interface ContentWatcher {
  /** Runs a pending change now (the app is about to be suspended). */
  flush(): void;
  stop(): void;
}

/**
 * Calls `onChange` (debounced) only when the content of a watched file differs, a watched file
 * appears or disappears, or the repo changes. A sha-only change (our own PUT) and unrelated
 * files do not fire: derived artefacts (widget snapshot, notifications) depend on content only.
 * `immediate` skips the debounce for a change that must not wait (the first snapshot).
 */
export function watchContent(
  paths: (tree: Tree) => string[],
  onChange: () => void,
  { delayMs, immediate }: { delayMs: number; immediate?: () => boolean },
): ContentWatcher {
  let seen = new Map<string, string>();
  let seenRepo: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false;

  const fire = () => {
    clearTimeout(timer);
    timer = undefined;
    pending = false;
    onChange();
  };

  const stopEffect = effect(() => {
    const open = githubFileStore.openFiles.value;
    const repo = githubProfileStore.currentRepo.value?.full_name;
    const next = new Map<string, string>();
    for (const path of paths(githubFileStore.tree.peek())) {
      const file = open[path];
      if (file) next.set(path, file.content);
    }
    let changed = repo !== seenRepo || next.size !== seen.size;
    if (!changed) {
      for (const [path, content] of next) {
        if (seen.get(path) !== content) {
          changed = true;
          break;
        }
      }
    }
    seen = next;
    seenRepo = repo;
    if (!changed) return;
    if (immediate?.()) {
      fire();
      return;
    }
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(fire, delayMs);
  });

  return {
    flush: () => {
      if (pending) fire();
    },
    stop: () => {
      stopEffect();
      clearTimeout(timer);
      pending = false;
    },
  };
}
