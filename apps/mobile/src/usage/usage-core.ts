/**
 * On-device usage log: which views open, how long they stay on screen and how long the first
 * frame takes. Pure data and formatting; `usage-store.ts` owns timing and persistence.
 * Nothing here leaves the device unless the owner shares the report text.
 */

/** Samples kept per view for the median and p90; older ones are overwritten in a ring. */
export const SAMPLE_CAP = 40;
/** Views kept; past this the least opened one is dropped so the log stays small. */
export const VIEW_CAP = 80;

export interface Timing {
  n: number;
  sum: number;
  max: number;
  /** Ring of recent samples in ms (rounded). */
  samples: number[];
  /** Next ring slot. */
  at: number;
}

export interface ViewStats {
  opens: number;
  /** Time on screen while the app was in the foreground, ms. */
  shownMs: number;
  /** Navigation to first frame, ms. */
  frame: Timing;
}

export interface UsageLog {
  v: 1;
  /** Epoch ms of the first record. */
  since: number;
  starts: number;
  /** JS load to first screen frame, ms. */
  startup: Timing;
  views: Record<string, ViewStats>;
}

export const emptyTiming = (): Timing => ({ n: 0, sum: 0, max: 0, samples: [], at: 0 });

export const emptyLog = (now: number): UsageLog => ({
  v: 1,
  since: now,
  starts: 0,
  startup: emptyTiming(),
  views: {},
});

/** Mutates for speed: this runs on every navigation. */
export function addSample(t: Timing, ms: number): void {
  const v = Math.max(0, Math.round(ms));
  t.n += 1;
  t.sum += v;
  if (v > t.max) t.max = v;
  if (t.samples.length < SAMPLE_CAP) t.samples.push(v);
  else t.samples[t.at] = v;
  t.at = (t.at + 1) % SAMPLE_CAP;
}

function view(log: UsageLog, key: string): ViewStats {
  let s = log.views[key];
  if (!s) {
    const keys = Object.keys(log.views);
    if (keys.length >= VIEW_CAP) {
      let least = keys[0] as string;
      for (const k of keys)
        if ((log.views[k]?.opens ?? 0) < (log.views[least]?.opens ?? 0)) least = k;
      delete log.views[least];
    }
    s = { opens: 0, shownMs: 0, frame: emptyTiming() };
    log.views[key] = s;
  }
  return s;
}

export const recordOpen = (log: UsageLog, key: string): void => {
  view(log, key).opens += 1;
};

export const recordFrame = (log: UsageLog, key: string, ms: number): void => {
  addSample(view(log, key).frame, ms);
};

export const recordShown = (log: UsageLog, key: string, ms: number): void => {
  if (ms > 0) view(log, key).shownMs += ms;
};

const SAFE_SEGMENT = /^[A-Za-z0-9_\-[\].]+$/;

/**
 * A view name from expo-router's segments, which are the route file names (`[slug]`, never the
 * value), so no title, file name or id gets in. Groups like `(tabs)` are dropped; anything that
 * does not look like a file name becomes `?` in case a router version ever passes values.
 */
export function viewKey(segments: readonly string[]): string {
  const parts = segments
    .filter((s) => s && !(s.startsWith('(') && s.endsWith(')')))
    .map((s) => (SAFE_SEGMENT.test(s) && s.length <= 40 ? s : '?'));
  return parts.length ? parts.join('/') : 'index';
}

/** Parses a stored log; a missing, old or broken one starts fresh. */
export function parseLog(raw: string | null, now: number): UsageLog {
  if (!raw) return emptyLog(now);
  try {
    const log = JSON.parse(raw) as UsageLog;
    if (log?.v !== 1 || typeof log.views !== 'object' || !log.startup) return emptyLog(now);
    return log;
  } catch {
    return emptyLog(now);
  }
}

export function percentile(t: Timing, p: number): number | null {
  if (!t.samples.length) return null;
  const sorted = [...t.samples].sort((a, b) => a - b);
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i] ?? null;
}

export function formatMs(ms: number | null): string {
  if (ms === null) return '–';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export interface ReportContext {
  now: number;
  platform: string;
  appVersion: string;
}

export interface ViewRow {
  key: string;
  stats: ViewStats;
}

/** Most opened first; ties by time on screen. */
export function rankedViews(log: UsageLog): ViewRow[] {
  return Object.entries(log.views)
    .map(([key, stats]) => ({ key, stats }))
    .sort((a, b) => b.stats.opens - a.stats.opens || b.stats.shownMs - a.stats.shownMs);
}

/** Views whose p90 first frame is slower than this are listed as slow. */
export const SLOW_FRAME_MS = 200;

/** Plain text with a Markdown table, written to be pasted into a chat. */
export function formatReport(log: UsageLog, ctx: ReportContext): string {
  const rows = rankedViews(log);
  const days = Math.max(1, Math.round((ctx.now - log.since) / 86_400_000));
  const totalShown = rows.reduce((a, r) => a + r.stats.shownMs, 0);
  const lines = [
    '# kaihuman usage report',
    '',
    `App: mobile ${ctx.appVersion || '?'} on ${ctx.platform}`,
    `Period: ${day(log.since)} to ${day(ctx.now)} (${days} day${days === 1 ? '' : 's'})`,
    `App starts: ${log.starts}; JS load to first screen: median ${formatMs(percentile(log.startup, 50))}, p90 ${formatMs(percentile(log.startup, 90))}, max ${formatMs(log.startup.n ? log.startup.max : null)}`,
    `Time in the app: ${formatDuration(totalShown)}`,
    '',
  ];
  if (!rows.length) {
    lines.push('No views recorded yet.');
  } else {
    lines.push(
      '## Views',
      '',
      '| View | Opens | On screen | First frame median | p90 | max |',
      '|---|---:|---:|---:|---:|---:|',
    );
    for (const { key, stats } of rows) {
      const f = stats.frame;
      lines.push(
        `| ${key} | ${stats.opens} | ${formatDuration(stats.shownMs)} | ${formatMs(percentile(f, 50))} | ${formatMs(percentile(f, 90))} | ${formatMs(f.n ? f.max : null)} |`,
      );
    }
    const slow = rows.filter((r) => (percentile(r.stats.frame, 90) ?? 0) > SLOW_FRAME_MS);
    lines.push('');
    lines.push(
      slow.length
        ? `Slow views (p90 first frame over ${SLOW_FRAME_MS} ms): ${slow.map((r) => r.key).join(', ')}`
        : `No view has a p90 first frame over ${SLOW_FRAME_MS} ms.`,
    );
  }
  lines.push(
    '',
    'Notes: "First frame" is the time from a navigation (or a mode switch such as board › streams) to the next drawn frame, so it includes the render but not data that loads later. Median and p90 use the last 40 samples per view. A route with modes (board) books its time on screen to its mode rows. View names are route patterns: no titles, file names, ids or content are recorded. The log stays on this device.',
  );
  return lines.join('\n');
}
