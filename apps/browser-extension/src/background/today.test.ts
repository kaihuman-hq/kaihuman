import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildToday,
  businessToday,
  DEFAULT_ACTION_LOG_PATH,
  fetchToday,
  habitWeek,
  type TodayCache,
  timerState,
  upcomingEvents,
  worldClocks,
} from './today';

// Local time throughout: the console's widgets count days in the user's own timezone.
const NOW = new Date(2026, 8, 23, 10, 30);

const cache = (files: Record<string, string>, over: Partial<TodayCache> = {}): TodayCache => ({
  repo: 'o/r',
  appFolder: '.kh',
  actionLogPaths: [],
  files: Object.entries(files).map(([path, content]) => ({ path, sha: `sha-${path}`, content })),
  etag: null,
  fetchedAt: 1,
  ...over,
});

describe('upcomingEvents', () => {
  const csv = [
    'name;type;start iso date;end iso date',
    'Offsite;general;2026-09-25;2026-09-26',
    'Conference;general;2026-10-20;2026-10-22',
    'Trip;general;2026-09-20;2026-09-24',
    'Over;general;2026-09-01;2026-09-02',
    'Anna;birthday;1990-09-24;1990-09-24',
    'Mum;birthday;1962-11-21;1962-11-21',
  ].join('\n');

  it('keeps the next seven days, a birthday in its next year and an event still running', () => {
    const events = upcomingEvents('p.events.csv', csv, NOW);
    expect(events.map((e) => [e.name, e.daysUntil, e.date])).toEqual([
      ['Trip', 0, '2026-09-20'],
      ['Anna', 1, '2026-09-24'],
      ['Offsite', 2, '2026-09-25'],
    ]);
  });
});

describe('todos', () => {
  const md = [
    '---',
    'milestones:',
    '  - id: v1',
    '    name: Launch',
    '    dueDate: 2026-09-30',
    '  - id: v0',
    '    name: Alpha',
    '    dueDate: 2026-09-01',
    '---',
    '',
    '- [>] Implement demo mode #dev !v1',
    '::created:: 2026-09-01T00:00:00.000Z',
    '- [ ] Write announcement #marketing !v1',
    '- [ ] Fix the alpha bug !v0',
    '- [x] Done alpha thing !v0',
  ].join('\n');

  it('summarises what is in progress, overdue and next due', () => {
    const today = buildToday(cache({ '.kh/projects.todos.md': md }), NOW);
    expect(today.inProgress).toEqual([
      { text: 'Implement demo mode', path: '.kh/projects.todos.md', dueDate: '2026-09-30' },
    ]);
    expect(today.overdue).toEqual([
      {
        text: 'Fix the alpha bug',
        path: '.kh/projects.todos.md',
        milestone: 'Alpha',
        dueDate: '2026-09-01',
      },
    ]);
    expect(today.milestone).toMatchObject({ name: 'Launch', daysUntil: 7, open: 2 });
  });

  it('counts the inbox backlog', () => {
    const inbox = '- [ ] one\n- [ ] two\n- [x] three\n';
    expect(buildToday(cache({ '.kh/inbox.todos.md': inbox }), NOW).inbox).toEqual({
      path: '.kh/inbox.todos.md',
      count: 2,
    });
  });
});

describe('habits', () => {
  const csv = [
    'iso date;goal reached',
    '2026-09-19;x',
    '2026-09-20;',
    '2026-09-21;x',
    '2026-09-22;x',
  ].join('\n');

  it('reports each habit file with its name', () => {
    expect(buildToday(cache({ '.kh/health.habit.csv': csv }), NOW).habits).toEqual([
      {
        path: '.kh/health.habit.csv',
        name: 'health',
        checkedToday: false,
        streak: 2,
        atRisk: true,
        week: [false, false, true, false, true, true, false],
      },
    ]);
  });

  it('marks the last seven days, the oldest first and today last', () => {
    expect(habitWeek(`${csv}\n2026-09-23;x\n2026-09-17;x\n2026-09-16;x`, NOW)).toEqual([
      true,
      false,
      true,
      false,
      true,
      true,
      true,
    ]);
    expect(habitWeek('', NOW)).toEqual(Array(7).fill(false));
  });
});

describe('time tracking', () => {
  const csv = 'iso date;time\n2026-09-23;08:00,12:00,12:30\n2026-09-22;08:00,17:00\n';

  it('knows a running timer and the minutes already closed today', () => {
    expect(timerState(csv, NOW)).toEqual({
      running: true,
      closedMinutes: 240,
      runningSince: '12:30',
    });
    expect(timerState('iso date;time\n', NOW)).toEqual({ running: false, closedMinutes: 0 });
  });
});

describe('clocks', () => {
  it('labels each zone by its first city', () => {
    const json = JSON.stringify({
      timezones: [
        { name: 'Europe/Berlin', cities: ['Berlin', 'Munich'] },
        { name: 'Asia/Tokyo', cities: [] },
        { cities: ['nameless'] },
      ],
    });
    expect(worldClocks(json)).toEqual([
      { zone: 'Europe/Berlin', label: 'Berlin' },
      { zone: 'Asia/Tokyo', label: 'Tokyo' },
    ]);
    expect(worldClocks('not json')).toEqual([]);
  });
});

describe('read it later', () => {
  const json = JSON.stringify({
    items: [
      { id: 'a', url: 'https://a.example', name: 'A', status: 'new', tags: [], createdAt: 30 },
      { id: 'b', url: 'https://b.example', name: 'B', status: 'read', tags: [], createdAt: 10 },
      { id: 'c', url: 'https://c.example', name: 'C', status: 'new', tags: [], createdAt: 20 },
    ],
  });

  it('leaves an item with an unsafe link off the list', () => {
    const unsafe = JSON.stringify({
      items: [
        { id: 'x', url: 'javascript:alert(1)', name: 'X', status: 'new', tags: [], createdAt: 1 },
        { id: 'a', url: 'https://a.example', name: 'A', status: 'new', tags: [], createdAt: 2 },
      ],
    });
    const today = buildToday(cache({ 'x.readitlater.json': unsafe }), NOW);
    expect(today.readLater.map((item) => item.id)).toEqual(['a']);
  });

  it('lists the oldest unread items first', () => {
    const today = buildToday(cache({ 'x.readitlater.json': json }), NOW);
    expect(today.readLater.map((item) => item.id)).toEqual(['c', 'a']);
    expect(today.unreadCount).toBe(2);
  });

  it('orders the list by the cached ranking and names its reasons', () => {
    const ranking = {
      ids: ['a', 'gone'],
      reasons: { a: 'About Payments', gone: 'unlisted' },
      computedAt: 1,
    };
    const today = buildToday(cache({ 'x.readitlater.json': json }), NOW, ranking);
    expect(today.readLater.map((item) => item.id)).toEqual(['a', 'c']);
    expect(today.readLaterReasons).toEqual({ a: 'About Payments' });
  });

  it('flags unread items saved over 60 days ago for archiving', () => {
    const old = JSON.stringify({
      items: [
        {
          id: 'old',
          url: 'https://o.example',
          name: 'O',
          status: 'new',
          createdAt: NOW.getTime() - 61 * 86_400_000,
        },
        { id: 'new', url: 'https://n.example', name: 'N', status: 'new', createdAt: NOW.getTime() },
      ],
    });
    expect(buildToday(cache({ 'x.readitlater.json': old }), NOW).archive).toEqual(['old']);
  });

  it('counts every unread item, not only the ones listed', () => {
    const many = JSON.stringify({
      items: ['a', 'b', 'c', 'd'].map((id) => ({
        id,
        url: `https://${id}.example`,
        status: 'new',
      })),
    });
    const today = buildToday(cache({ 'x.readitlater.json': many }), NOW);
    expect(today.readLater).toHaveLength(3);
    expect(today.unreadCount).toBe(4);
  });
});

describe('buildToday', () => {
  it('prefers the app folder’s action log and falls back on the worker default', () => {
    expect(
      buildToday(
        cache({}, { actionLogPaths: ['notes/x.actionlog.md', '.kh/daily.actionlog.md'] }),
        NOW,
      ).actionLogPath,
    ).toBe('.kh/daily.actionlog.md');
    expect(buildToday(cache({}), NOW).actionLogPath).toBe(DEFAULT_ACTION_LOG_PATH);
  });

  const todos = [
    '---',
    'milestones:',
    '  - id: a',
    '    name: Alpha',
    '    dueDate: 2026-09-20',
    '  - id: b',
    '    name: Beta',
    '    dueDate: 2026-09-10',
    '  - id: c',
    '    name: Gamma',
    '    dueDate: 2026-10-30',
    '---',
    '- [ ] late-a #x !a',
    '- [ ] later-b #x !b',
    '- [>] doing-c #x !c',
    '- [>] doing-none',
    '- [>] doing-b !b',
  ].join('\n');

  it('overdue sorted by most days overdue', () => {
    const { overdue } = buildToday(cache({ 'p.todos.md': todos }), NOW);
    expect(overdue.map((t) => [t.text, t.dueDate])).toEqual([
      ['later-b', '2026-09-10'],
      ['doing-b', '2026-09-10'],
      ['late-a', '2026-09-20'],
    ]);
  });

  it('in progress sorted by milestone due date, none last', () => {
    const { inProgress } = buildToday(cache({ 'p.todos.md': todos }), NOW);
    expect(inProgress.map((t) => [t.text, t.dueDate])).toEqual([
      ['doing-b', '2026-09-10'],
      ['doing-c', '2026-10-30'],
      ['doing-none', undefined],
    ]);
  });

  it('habits at risk come first', () => {
    const row = (day: string) => `${day};x`;
    const { habits } = buildToday(
      cache({
        'a.habit.csv': ['iso date;reached', row('2026-09-23')].join('\n'),
        'b.habit.csv': ['iso date;reached', row('2026-09-22')].join('\n'),
      }),
      NOW,
    );
    expect(habits.map((h) => [h.name, h.atRisk])).toEqual([
      ['b', true],
      ['a', false],
    ]);
  });

  it('resurfaces up to 2 seed or exploring ideas idle for 30 days, oldest first', () => {
    const idea = (title: string, status: string, updated: string, log = '') =>
      [
        '---',
        `title: ${title}`,
        `status: ${status}`,
        'created: 2026-01-01T09:00+00:00',
        `updated: ${updated}`,
        '---',
        `# ${title}`,
        '',
        '## Log',
        log,
      ].join('\n');
    const { resurface } = buildToday(
      cache({
        '.kh/ideas/old.md': idea('Old', 'seed', '2026-07-01T09:00+00:00'),
        '.kh/ideas/older.md': idea('Older', 'exploring', '2026-06-01T09:00+00:00'),
        '.kh/ideas/third.md': idea('Third', 'seed', '2026-08-01T09:00+00:00'),
        '.kh/ideas/fresh.md': idea('Fresh', 'seed', '2026-08-24T09:00+00:00'),
        '.kh/ideas/committed.md': idea('Done', 'committed', '2026-01-01T09:00+00:00'),
        '.kh/ideas/logged.md': idea(
          'Logged',
          'seed',
          '2026-01-01T09:00+00:00',
          '- 2026-09-20 08:00 · human · touched',
        ),
      }),
      NOW,
    );
    expect(resurface).toEqual([
      {
        slug: 'older',
        title: 'Older',
        status: 'exploring',
        lastActivity: '2026-06-01',
        path: '.kh/ideas/older.md',
      },
      {
        slug: 'old',
        title: 'Old',
        status: 'seed',
        lastActivity: '2026-07-01',
        path: '.kh/ideas/old.md',
      },
    ]);
  });

  it('keeps an idea idle 30 days and drops one idle 29', () => {
    const idea = (updated: string) =>
      `---\ntitle: T\nstatus: seed\nupdated: ${updated}\n---\n# T\n`;
    const { resurface } = buildToday(
      cache({
        '.kh/ideas/thirty.md': idea('2026-08-24T09:00+00:00'),
        '.kh/ideas/twenty-nine.md': idea('2026-08-25T09:00+00:00'),
      }),
      NOW,
    );
    expect(resurface.map((r) => r.slug)).toEqual(['thirty']);
  });
});

describe('fetchToday', () => {
  afterEach(() => vi.unstubAllGlobals());

  const tree = {
    tree: [
      { path: '.kh/health.habit.csv', type: 'blob', sha: 'h1' },
      { path: '.kh/projects.todos.md', type: 'blob', sha: 't2' },
      { path: '.kh/daily.actionlog.md', type: 'blob', sha: 'l1' },
      { path: 'notes/readme.md', type: 'blob', sha: 'n1' },
    ],
  };

  it('reads only the files whose blob changed, and lists the action logs', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes('/git/trees/')
        ? { ok: true, status: 200, json: async () => tree, headers: { get: () => 'etag-2' } }
        : { ok: true, status: 200, text: async () => 'fresh todos' },
    );
    vi.stubGlobal('fetch', fetchMock);
    const previous = cache({ '.kh/health.habit.csv': 'cached habit' });
    previous.files[0] = { ...(previous.files[0] as TodayCache['files'][0]), sha: 'h1' };

    const next = await fetchToday('t', 'o/r', previous);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://api.github.com/repos/o/r/contents/.kh/projects.todos.md',
    );
    expect(next.files.map((f) => [f.path, f.content])).toEqual([
      ['.kh/health.habit.csv', 'cached habit'],
      ['.kh/projects.todos.md', 'fresh todos'],
    ]);
    expect(next.actionLogPaths).toEqual(['.kh/daily.actionlog.md']);
    expect(next.appFolder).toBe('.kh');
    expect(next.etag).toBe('etag-2');
  });

  it('fetches and keeps only this month’s business time file and the timer', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 2, 12));
    try {
      const t = [
        '.kh/business/time/2026-10.jsonl',
        '.kh/business/time/2026-11.jsonl',
        '.kh/business/time/running.yaml',
        '.kh/business/business.yaml',
      ].map((path, i) => ({ path, type: 'blob', sha: `b${i}` }));
      const fetchMock = vi.fn(async (url: string) =>
        url.includes('/git/trees/')
          ? { ok: true, status: 200, json: async () => ({ tree: t }), headers: { get: () => 'e' } }
          : { ok: true, status: 200, text: async () => 'x' },
      );
      vi.stubGlobal('fetch', fetchMock);
      const previous = cache({ '.kh/business/time/2026-10.jsonl': 'old' });

      const next = await fetchToday('t', 'o/r', previous);

      expect(next.files.map((f) => f.path)).toEqual([
        '.kh/business/time/2026-11.jsonl',
        '.kh/business/time/running.yaml',
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('replays the ETag and keeps the cache on a 304', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 304 }));
    vi.stubGlobal('fetch', fetchMock);
    const previous = cache({ 'a.habit.csv': 'x' }, { etag: 'etag-1' });

    const next = await fetchToday('t', 'o/r', previous);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as unknown[])[1]).toMatchObject({
      headers: { 'If-None-Match': 'etag-1' },
    });
    expect(next.files).toEqual(previous.files);
    expect(next.fetchedAt).toBeGreaterThan(previous.fetchedAt);
  });
});

describe('businessToday', () => {
  const entry = (date: string, minutes: number) =>
    JSON.stringify({
      id: '01J8ZK3V5E7Q9R2T4W6Y8A0C2E',
      date,
      minutes,
      client: 'acme-gmbh',
      note: 'x',
    });
  const month = [entry('2026-09-23', 90), entry('2026-09-22', 200), entry('2026-09-23', 60)].join(
    '\n',
  );

  it('sums only today’s entries', () => {
    expect(businessToday(month, null, '2026-09-23', NOW)).toEqual({
      minutesToday: 150,
      running: null,
    });
  });

  it('adds the minutes a running timer has elapsed, rounded down', () => {
    const startedAt = new Date(2026, 8, 23, 9, 0, 30).toISOString();
    const now = new Date(2026, 8, 23, 10, 30, 29); // 89m59s later
    const result = businessToday(
      month,
      `client: acme-gmbh\nstarted_at: ${startedAt}\n`,
      '2026-09-23',
      now,
    );
    expect(result).toEqual({
      minutesToday: 150 + 89,
      running: { client: 'acme-gmbh', since: startedAt },
    });
  });

  it('counts a timer started yesterday from local midnight', () => {
    const now = new Date(2026, 8, 23, 1, 30);
    const startedAt = new Date(2026, 8, 22, 22, 0).toISOString();
    const result = businessToday(
      null,
      `client: acme-gmbh\nstarted_at: ${startedAt}\n`,
      '2026-09-23',
      now,
    );
    expect(result.minutesToday).toBe(90);
  });

  it('tolerates a malformed line and an invalid timer', () => {
    const jsonl = `${entry('2026-09-23', 30)}\nnot json\n`;
    expect(
      businessToday(jsonl, 'client: acme-gmbh\nstarted_at: yesterday\n', '2026-09-23', NOW),
    ).toEqual({ minutesToday: 30, running: null });
  });

  it('is null when the repo has no business files', () => {
    expect(buildToday(cache({}), NOW).business).toBeNull();
  });

  it('reads this month’s file and the timer from the synced files', () => {
    const summary = buildToday(
      cache({
        '.kh/business/time/2026-09.jsonl': month,
        '.kh/business/time/2026-08.jsonl': entry('2026-09-23', 999),
        '.kh/business/time/running.yaml': `client: acme-gmbh\nstarted_at: ${new Date(2026, 8, 23, 9, 0).toISOString()}\n`,
      }),
      NOW,
    );
    expect(summary.business?.minutesToday).toBe(150 + 90);
    expect(summary.business?.running?.client).toBe('acme-gmbh');
  });
});
