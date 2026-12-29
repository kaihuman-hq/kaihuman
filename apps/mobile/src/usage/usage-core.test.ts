import { describe, expect, it } from 'vitest';
import {
  addSample,
  emptyLog,
  emptyTiming,
  formatReport,
  parseLog,
  percentile,
  recordFrame,
  recordOpen,
  recordShown,
  SAMPLE_CAP,
  VIEW_CAP,
  viewKey,
} from './usage-core.js';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 20);

describe('viewKey', () => {
  it('drops route groups and keeps file-name patterns', () => {
    expect(viewKey(['(tabs)', 'board'])).toBe('board');
    expect(viewKey(['(tabs)', 'ideas', '[slug]'])).toBe('ideas/[slug]');
    expect(viewKey(['files', '[...path]'])).toBe('files/[...path]');
    expect(viewKey([])).toBe('index');
  });

  it('never lets a value with spaces or slashes through', () => {
    expect(viewKey(['files', 'My secret plan.md'])).toBe('files/?');
    expect(viewKey(['wiki', 'a/b'])).toBe('wiki/?');
  });
});

describe('timings', () => {
  it('keeps a ring of the last samples and a running max', () => {
    const t = emptyTiming();
    for (let i = 1; i <= SAMPLE_CAP + 10; i++) addSample(t, i);
    expect(t.samples).toHaveLength(SAMPLE_CAP);
    expect(t.n).toBe(SAMPLE_CAP + 10);
    expect(t.max).toBe(SAMPLE_CAP + 10);
    expect(Math.min(...t.samples)).toBe(11);
  });

  it('computes median and p90', () => {
    const t = emptyTiming();
    for (const v of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) addSample(t, v);
    expect(percentile(t, 50)).toBe(50);
    expect(percentile(t, 90)).toBe(90);
    expect(percentile(emptyTiming(), 50)).toBeNull();
  });
});

describe('log', () => {
  it('caps the number of views by dropping the least opened', () => {
    const log = emptyLog(T0);
    recordOpen(log, 'keep');
    recordOpen(log, 'keep');
    for (let i = 0; i < VIEW_CAP + 5; i++) recordOpen(log, `v${i}`);
    expect(Object.keys(log.views)).toHaveLength(VIEW_CAP);
    expect(log.views.keep?.opens).toBe(2);
  });

  it('starts fresh from broken or foreign storage', () => {
    expect(parseLog('{oops', T0).views).toEqual({});
    expect(parseLog('{"v":2}', T0).since).toBe(T0);
    const log = emptyLog(T0 - DAY);
    recordOpen(log, 'board');
    expect(parseLog(JSON.stringify(log), T0).views.board?.opens).toBe(1);
  });
});

describe('formatReport', () => {
  it('lists views as a Markdown table, most opened first, and names slow ones', () => {
    const log = emptyLog(T0);
    log.starts = 3;
    addSample(log.startup, 900);
    recordOpen(log, 'dashboard');
    for (let i = 0; i < 3; i++) recordOpen(log, 'board › streams');
    recordFrame(log, 'board › streams', 450);
    recordFrame(log, 'dashboard', 40);
    recordShown(log, 'board › streams', 125_000);
    const text = formatReport(log, { now: T0 + 9 * DAY, platform: 'ios 26', appVersion: '1.4.0' });
    expect(text).toContain('App: mobile 1.4.0 on ios 26');
    expect(text).toContain('Period: 2026-12-20 to 2026-12-29 (9 days)');
    expect(text).toContain('| board › streams | 3 | 2 min | 450 ms | 450 ms | 450 ms |');
    expect(text.indexOf('board › streams')).toBeLessThan(text.indexOf('| dashboard'));
    expect(text).toContain('Slow views (p90 first frame over 200 ms): board › streams');
  });

  it('says when nothing was recorded', () => {
    expect(formatReport(emptyLog(T0), { now: T0, platform: 'ios', appVersion: '' })).toContain(
      'No views recorded yet.',
    );
  });
});
