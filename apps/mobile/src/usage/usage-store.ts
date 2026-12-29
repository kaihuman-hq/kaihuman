import { signal } from '@preact/signals';
import {
  addSample,
  emptyLog,
  parseLog,
  recordFrame,
  recordOpen,
  recordShown,
  type UsageLog,
} from './usage-core.js';

export const USAGE_STORAGE_KEY = 'kh:usage:v1';
/** Writes are batched: at most one per this many ms, plus one when the app goes to background. */
export const SAVE_DELAY_MS = 20_000;

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface UsageDeps {
  storage: () => KeyValue;
  now: () => number;
  /** Monotonic clock for durations. */
  clock: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

/**
 * Records into memory and saves in batches, so a navigation costs a few object writes. Every
 * call swallows its own errors: usage tracking must never break or slow a screen.
 */
export class UsageTracker {
  private log: UsageLog | null = null;
  private saveTimer: unknown = null;
  private route: string | null = null;
  /** Mode per route, e.g. board → streams; set by the view that owns the switch. */
  private modes = new Map<string, string>();
  private shownKey: string | null = null;
  private shownSince = 0;
  private foreground = true;
  /** Bumped on every write, so a settings screen can re-read. */
  readonly version = signal(0);

  constructor(private readonly deps: UsageDeps) {}

  private data(): UsageLog {
    if (!this.log) {
      let raw: string | null = null;
      try {
        raw = this.deps.storage().getItem(USAGE_STORAGE_KEY);
      } catch {}
      this.log = parseLog(raw, this.deps.now());
    }
    return this.log;
  }

  private changed(): void {
    if (this.saveTimer === null) {
      this.saveTimer = this.deps.setTimeout(() => {
        this.saveTimer = null;
        this.save();
      }, SAVE_DELAY_MS);
    }
  }

  save(): void {
    if (!this.log) return;
    if (this.saveTimer !== null) {
      this.deps.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      this.deps.storage().setItem(USAGE_STORAGE_KEY, JSON.stringify(this.log));
    } catch {}
  }

  private safe(fn: () => void): void {
    try {
      fn();
      this.changed();
    } catch {}
  }

  /** The key time on screen is booked to: the route, or its mode when it has one. */
  private currentKey(): string | null {
    if (!this.route) return null;
    const mode = this.modes.get(this.route);
    return mode ? `${this.route} › ${mode}` : this.route;
  }

  private bookShown(): void {
    const now = this.deps.clock();
    if (this.shownKey && this.foreground)
      recordShown(this.data(), this.shownKey, now - this.shownSince);
    this.shownKey = this.currentKey();
    this.shownSince = now;
  }

  appStarted(msToFirstFrame: number): void {
    this.safe(() => {
      const log = this.data();
      log.starts += 1;
      addSample(log.startup, msToFirstFrame);
    });
  }

  /** A route became the one on screen. */
  routeOpened(route: string): void {
    this.safe(() => {
      if (route === this.route) return;
      this.route = route;
      this.bookShown();
      const log = this.data();
      recordOpen(log, route);
      const mode = this.modes.get(route);
      if (mode) recordOpen(log, `${route} › ${mode}`);
      this.version.value += 1;
    });
  }

  routeFrame(route: string, ms: number): void {
    this.safe(() => recordFrame(this.data(), route, ms));
  }

  /** A view switched mode (board: streams, tasks, board). Returns the key to time, if on screen. */
  modeChanged(route: string, mode: string): string | null {
    let timed: string | null = null;
    this.safe(() => {
      if (this.modes.get(route) === mode) return;
      this.modes.set(route, mode);
      if (this.route !== route) return;
      this.bookShown();
      timed = `${route} › ${mode}`;
      recordOpen(this.data(), timed);
    });
    return timed;
  }

  modeFrame(key: string, ms: number): void {
    this.safe(() => recordFrame(this.data(), key, ms));
  }

  setForeground(active: boolean): void {
    try {
      if (active === this.foreground) return;
      this.bookShown();
      this.foreground = active;
      if (!active) this.save();
    } catch {}
  }

  snapshot(): UsageLog {
    this.bookShown();
    return clone(this.data());
  }

  reset(): void {
    try {
      this.log = emptyLog(this.deps.now());
      this.shownSince = this.deps.clock();
      this.save();
      this.version.value += 1;
    } catch {}
  }
}

const clone = (log: UsageLog): UsageLog => JSON.parse(JSON.stringify(log));
