import { getCoreStorage } from '@kaihuman/core';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { clock, jsStartedAt } from './start-mark.js';
import { viewKey } from './usage-core.js';
import { UsageTracker } from './usage-store.js';

/** The app's one tracker. Storage is read on the first record, not at import. */
export const usage = new UsageTracker({
  storage: getCoreStorage,
  now: Date.now,
  clock,
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
});

const nextFrame = (fn: () => void): (() => void) => {
  if (typeof requestAnimationFrame !== 'function') {
    const t = setTimeout(fn, 0);
    return () => clearTimeout(t);
  }
  const id = requestAnimationFrame(fn);
  return () => cancelAnimationFrame(id);
};

/**
 * Times a key from the render that first sees it to the next drawn frame. The start is taken in
 * render on purpose: the parent renders before the new screen does, so the time covers it.
 */
function useFirstFrame(key: string | null, done: (key: string, ms: number) => void): void {
  const started = useRef<{ key: string | null; at: number }>({ key: null, at: 0 });
  if (key !== started.current.key) started.current = { key, at: clock() };
  const doneRef = useRef(done);
  doneRef.current = done;
  useEffect(() => {
    if (key === null) return;
    const at = started.current.at;
    return nextFrame(() => doneRef.current(key, clock() - at));
  }, [key]);
}

let started = false;

/** Root layout: books every route change, its first frame, app starts and foreground time. */
export function useRouteUsage(segments: readonly string[]): void {
  const key = viewKey(segments);
  useEffect(() => {
    usage.routeOpened(key);
  }, [key]);
  useFirstFrame(key, (k, ms) => {
    usage.routeFrame(k, ms);
    if (!started) {
      started = true;
      usage.appStarted(clock() - jsStartedAt);
    }
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => usage.setForeground(s === 'active'));
    return () => sub.remove();
  }, []);
}

/** A view with its own mode switch (the board hub) books each mode as `route › mode`. */
export function useModeUsage(route: string, mode: string): void {
  const timed = useRef<string | null>(null);
  const key = `${route} › ${mode}`;
  useEffect(() => {
    timed.current = usage.modeChanged(route, mode);
  }, [route, mode]);
  useFirstFrame(key, (k, ms) => {
    // Only a switch while on screen is timed; the first mount is the route's frame.
    if (timed.current === k) usage.modeFrame(k, ms);
  });
}
