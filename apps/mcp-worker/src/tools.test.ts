import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clockAt } from './clock.js';
import { RepoFiles } from './github.js';
import { KIND_NAMES, KINDS } from './kinds.js';
import { createServer } from './server.js';
import { FakeGithub } from './testing/fake-github.js';
import { Workspace } from './workspace.js';

/** Late on Friday in UTC, already Saturday 2027-01-02 in Berlin. */
const NOW = new Date('2027-01-01T23:30:00Z');

/** Tool results are checked field by field. */
type Result = any;

let github: FakeGithub;
beforeEach(() => {
  github = new FakeGithub();
  vi.stubGlobal('fetch', github.fetch);
});
afterEach(() => vi.unstubAllGlobals());

/** Like the worker: a new server and file listing for every request. */
async function connect(timeZone = 'Europe/Berlin', now = NOW): Promise<Client> {
  const files = new RepoFiles('ghu_x', github.repo, 'main', async () => {});
  const server = createServer(new Workspace(files, clockAt(now, timeZone)));
  const client = new Client({ name: 'test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

async function call(name: string, args: object = {}, at?: Client) {
  const client = at ?? (await connect());
  const result = await client.callTool({ name, arguments: args as Record<string, unknown> });
  const text = (result.content as { text: string }[])[0]?.text ?? '';
  return { error: result.isError ? text : undefined, text };
}

async function ok(name: string, args: object = {}, at?: Client): Promise<Result> {
  const { error, text } = await call(name, args, at);
  if (error !== undefined) throw new Error(`${name}: ${error}`);
  return JSON.parse(text);
}

const fails = async (name: string, args: object = {}): Promise<string> => {
  const before = github.commits.length;
  const { error } = await call(name, args);
  expect(error, `${name} should fail`).toBeDefined();
  expect(github.commits.length).toBe(before);
  return error ?? '';
};

const create = (kind: string, name = 'w') => ok('create_widget', { kind, name });
const read = (file = 'w', more: object = {}) => ok('read_widget', { file, ...more });

describe('general tools', () => {
  it('annotates every tool, and marks the ones that only read', async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools.length).toBeGreaterThan(30);
    expect(tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name)).toEqual([
      'list_widgets',
      'read_widget',
      'find_todos',
    ]);
    expect(tools.every((t) => t.description && t.annotations?.title)).toBe(true);
  });

  it('creates, lists and reads every kind of widget', async () => {
    for (const kind of KIND_NAMES.filter((k) => k !== 'palette_settings')) {
      const { file } = await create(kind, `my ${kind.replace('_', ' ')}`);
      expect(file.endsWith(KINDS[kind].suffix)).toBe(true);
      expect((await read(file)).kind).toBe(kind);
    }
    const listing = await ok('list_widgets');
    expect(listing.widgets).toHaveLength(KIND_NAMES.length - 1);
    expect(listing).toMatchObject({ today: '2027-01-02', localTime: '00:30' });
    expect(listing.dashboards[0].widgets).toHaveLength(KIND_NAMES.length - 1);
  });

  it('does not overwrite an existing widget', async () => {
    await create('habit');
    expect(await fails('create_widget', { kind: 'habit', name: 'w' })).toContain('exists');
  });

  it('takes a widget off the dashboard and puts it back', async () => {
    const { file } = await create('habit');
    await ok('dashboard_remove_widget', { file });
    expect((await ok('list_widgets')).dashboards[0].widgets).toEqual([]);
    await ok('dashboard_place_widget', { file });
    expect((await ok('list_widgets')).dashboards[0].widgets).toEqual([file]);
  });

  it('asks which file is meant when there are several', async () => {
    await create('habit', 'run');
    await create('habit', 'read');
    const error = await fails('habit_check_in');
    expect(error).toContain('run.habit.csv');
    expect(error).toContain('read.habit.csv');
    await ok('habit_check_in', { file: 'run' });
  });

  it('reports a misspelled field instead of ignoring it', async () => {
    expect(await fails('todo_add', { text: 'x', dueDate: '2027-01-03' })).toContain('dueDate');
  });

  it('leaves a JSON file that does not parse alone', async () => {
    github.files.set('.kh/w.vacation.json', '{ broken');
    expect(await fails('vacation_update', { from: '2027-07-01' })).toContain('not valid JSON');
    expect(github.files.get('.kh/w.vacation.json')).toBe('{ broken');
  });
});

describe('todos', () => {
  it('captures to the inbox and creates it on first use', async () => {
    const { file, todo } = await ok('todo_add', {
      text: 'Call the\nplumber',
      tags: ['#home'],
      due_date: '2027-01-02',
      due_time: '09:00',
      priority: 'high',
    });
    expect(file).toBe('.kh/inbox.todos.md');
    expect(todo).toMatchObject({
      text: 'Call the plumber',
      tags: ['home'],
      due: '2027-01-02T09:00',
      priority: 'high',
    });
    const found = await ok('find_todos', { due: 'today' });
    expect(found.todos).toMatchObject([{ id: todo.id, file }]);
  });

  it('does not write a plain inbox next to an encrypted one', async () => {
    github.files.set('.kh/inbox.todos.md.enc', 'secret');
    expect(await fails('todo_add', { text: 'x' })).toContain('encrypted');
  });

  it('reschedules, clears and finishes by id', async () => {
    await ok('todo_add', { text: 'first' });
    const { todo } = await ok('todo_add', { text: 'second', due_date: '2027-01-05' });
    const { id } = todo;
    const moved = await ok('todo_update', { id, due_date: '2027-02-01', text: 'renamed #work' });
    expect(moved.todo).toMatchObject({ id, text: 'renamed', tags: ['work'], due: '2027-02-01' });
    expect((await ok('todo_update', { id, due_date: null })).todo.due).toBeUndefined();
    await ok('todo_update', { id, status: 'done' });
    expect((await read('inbox')).entries.map((e: Result) => e.text)).toEqual(['first']);
    expect((await read('inbox', { include_done: true })).entries).toHaveLength(2);
  });

  it('moves a repeating todo to its next date', async () => {
    const { todo } = await ok('todo_add', {
      text: 'water plants',
      due_date: '2027-01-02',
      repeat: 'daily',
    });
    const done = await ok('todo_update', { id: todo.id, status: 'done' });
    expect(done.todo).toMatchObject({ status: 'backlog', due: '2027-01-03' });
  });

  it('refuses a repeat without a date and an unknown rule', async () => {
    expect(await fails('todo_add', { text: 'x', repeat: 'daily' })).toContain('due date');
    expect(
      await fails('todo_add', { text: 'x', repeat: 'sometimes', due_date: '2027-01-02' }),
    ).toContain('sometimes');
    const { todo } = await ok('todo_add', { text: 'x' });
    await fails('todo_update', { id: todo.id, repeat: 'weekly' });
  });

  it('groups todos under milestones', async () => {
    const { milestone } = await ok('milestone_save', { name: 'Launch 1', due_date: '2027-03-01' });
    const { todo } = await ok('todo_add', { text: 'x', milestone: 'launch 1' });
    expect(todo.milestone).toBe('Launch 1');
    await ok('milestone_save', { id: milestone.id, name: 'Launch 2' });
    expect((await read('inbox')).milestones).toMatchObject([
      { name: 'Launch 2', dueDate: '2027-03-01' },
    ]);
    await ok('delete_entry', { file: 'inbox', id: milestone.id });
    const after = await read('inbox');
    expect(after.milestones).toBeUndefined();
    expect(after.entries[0].milestone).toBeUndefined();
  });

  it('fails on an id that is gone', async () => {
    await ok('todo_add', { text: 'x' });
    expect(await fails('todo_update', { id: 'nope', status: 'done' })).toContain('Read the widget');
  });

  it('logs actions at the local time', async () => {
    await ok('action_log_add', { text: 'fixed the sink', tags: ['home'] });
    await ok('action_log_add', { text: 'earlier', date: '2026-12-31', time: '08:15' });
    const { entries } = await read('inbox.actionlog.md'.replace(/^/, '.kh/'));
    expect(entries[0].time).toMatch(/^2027-01-02.00:30/);
    expect(entries[1].time).toMatch(/^2026-12-31.08:15/);
    await ok('action_log_update', { file: '.kh/inbox.actionlog.md', id: entries[1].id, text: 'b' });
    expect((await read('.kh/inbox.actionlog.md')).entries[1].text).toBe('b');
  });
});

describe('planning', () => {
  it('changes only the vacation fields it is given', async () => {
    await create('vacation', 'summer');
    await ok('vacation_update', {
      title: 'Italy',
      from: '2027-07-01',
      to: '2027-07-14',
      budget: 2000,
    });
    const { vacation } = await ok('vacation_update', { from: '2027-07-03', budget: null });
    expect(vacation).toMatchObject({ title: 'Italy', from: '2027-07-03', to: '2027-07-14' });
    expect(vacation.budget).toBeUndefined();
    expect(await fails('vacation_update', { to: '2027-07-02' })).toContain('before');
  });

  it('adds and updates a destination', async () => {
    await create('vacation');
    const { destination } = await ok('vacation_save_destination', { name: 'Rome', price: 900 });
    const next = await ok('vacation_save_destination', {
      id: destination.id,
      rating: 4,
      price: null,
    });
    expect(next.destination).toMatchObject({ name: 'Rome', rating: 4 });
    expect(next.destination.price).toBeUndefined();
    await ok('delete_entry', { file: 'w', id: destination.id });
    expect((await read()).entries).toEqual([]);
  });

  it('builds a trip with steps', async () => {
    await create('travel');
    const { trip } = await ok('travel_save_trip', { title: 'Lisbon', start: '2027-05-01' });
    const { step } = await ok('travel_save_step', {
      trip_id: trip.id,
      type: 'hotel',
      fields: { from: '2027-05-01', to: '2027-05-04' },
      cost: 300,
    });
    const changed = await ok('travel_save_step', { id: step.id, cost: 350 });
    expect(changed.step).toMatchObject({ type: 'hotel', from: '2027-05-01', cost: 350 });
    await ok('travel_set_currency', { currency: 'USD' });
    expect(await read()).toMatchObject({ currency: 'USD', totalCost: 350 });
    expect(
      await fails('travel_save_step', { trip_id: trip.id, type: 'hotel', fields: { gate: 'A' } }),
    ).toContain('gate');
    await ok('travel_save_trip', { id: trip.id, end: '2027-05-04' });
    await fails('travel_save_trip', { id: trip.id, end: '2027-04-04' });
    await ok('delete_entry', { file: 'w', id: step.id });
    expect((await read()).entries[0]).toMatchObject({ title: 'Lisbon', steps: [] });
  });

  it('moves a one-day event as a whole', async () => {
    await create('events');
    await ok('event_save', { name: 'Concert', start_date: '2027-02-10' });
    const [event] = (await read()).entries;
    await ok('event_save', { id: event.id, start_date: '2027-02-12' });
    expect((await read()).entries).toMatchObject([
      { name: 'Concert', startDate: '2027-02-12', endDate: '2027-02-12' },
    ]);
  });
});

describe('trackers', () => {
  it('checks a habit in on the local day and takes it back', async () => {
    await create('habit');
    expect((await ok('habit_check_in')).date).toBe('2027-01-02');
    expect((await ok('habit_check_in')).commit).toBeNull();
    expect((await read()).checkedInToday).toBe(true);
    await ok('habit_check_in', { done: false });
    expect((await read()).checkedInToday).toBe(false);
    await fails('habit_check_in', { date: '2027-01-03' });
  });

  it('starts and stops the timer once', async () => {
    await create('time_tracking');
    await ok('timer_start');
    expect((await ok('timer_start')).commit).toBeNull();
    expect((await read()).running).toEqual({ since: '00:30' });
    await ok('timer_stop', {}, await connect('Europe/Berlin', new Date('2027-01-02T00:45:00Z')));
    expect((await read()).entries).toEqual([
      { date: '2027-01-02', intervals: [{ start: '00:30', end: '01:45' }] },
    ]);
    await fails('timer_stop');
  });

  it('adds time and breaks, and refuses overlaps', async () => {
    await create('time_tracking');
    const date = '2026-12-30';
    await ok('time_add', { date, start: '09:00', end: '12:00' });
    await ok('time_add', { date, start: '13:00', end: '17:00' });
    await ok('time_add_break', { date, minutes: 30 });
    expect((await read()).entries[0].intervals).toEqual([
      { start: '09:00', end: '12:00' },
      { start: '13:00', end: '14:45' },
      { start: '15:15', end: '17:00' },
    ]);
    expect(await fails('time_add', { date, start: '11:00', end: '12:30' })).toContain('overlaps');
    await fails('time_set_day', { date, intervals: [{ start: '09:00' }] });
    await ok('time_set_day', { date, intervals: [] });
    expect((await read()).entries).toEqual([]);
  });

  it('adds budget entries without touching the others', async () => {
    github.files.set('.kh/w.budget.csv', 'name;account;category;date;value\nRent;Giro;loan;x;9\n');
    await ok('budget_add', { name: 'Salary', account: 'Giro', category: 'earnings', amount: 3000 });
    expect(github.files.get('.kh/w.budget.csv')).toBe(
      'name;account;category;date;value\nRent;Giro;loan;x;9\nSalary;Giro;earnings;2027-01-02;3000\n',
    );
    await fails('budget_add', { name: 'a;b', account: 'x', category: 'food', amount: 1 });
    const salary = (await read('w', { query: 'salary' })).entries[0];
    await ok('delete_entry', { file: 'w', id: salary.id });
    expect((await read()).entries).toHaveLength(1);
  });

  it('records portfolio values', async () => {
    await create('stocks');
    await ok('stocks_add', { value: 1000, invested: 900, date: '2026-12-01' });
    await ok('stocks_add', { value: 1100 });
    const { entries } = await read();
    expect(entries).toMatchObject([
      { time: '2027-01-02T00:30:00', value: 1100, invest: 0 },
      { value: 1000, invest: 900 },
    ]);
    await ok('delete_entry', { file: 'w', id: entries[0].id });
    expect((await read()).entries).toHaveLength(1);
  });

  it('records meter readings once a day', async () => {
    await create('consumption');
    await ok('meter_add', { name: 'Hot Water', unit: 'm³' });
    await ok('meter_add', { name: 'Gas', unit: 'm³' });
    await ok('meter_add_reading', { date: '2026-12-01', readings: { Gas: 10, 'hot water': 5 } });
    await ok('meter_add_reading', { readings: { Gas: 20 } });
    expect((await read()).entries).toEqual([
      { date: '2027-01-02', readings: { Gas: 20 } },
      { date: '2026-12-01', readings: { Gas: 10, HotWater: 5 } },
    ]);
    await fails('meter_add_reading', { readings: { Gas: 21 } });
    await fails('meter_add_reading', { date: '2026-12-02', readings: { Power: 1 } });
    await fails('meter_add', { name: 'Gas' });
  });

  it('fills the automatic columns of a data collection', async () => {
    await create('data_collection');
    await ok('collection_set_columns', {
      columns: [
        { name: 'created', type: 'auto:date' },
        { name: 'a', type: 'number', unit: 'kg' },
        { name: 'b', type: 'number' },
        { name: 'sum', type: 'auto:number:sum' },
        { name: 'note', type: 'text' },
      ],
    });
    await ok('collection_add_row', { values: { a: 1.5, b: '2', note: 'ok, fine' } });
    expect((await read()).entries[0].values).toEqual({
      created: NOW.toISOString(),
      a: '1.5',
      b: '2',
      sum: '3.5',
      note: 'ok, fine',
    });
    await fails('collection_add_row', { values: { a: 1, b: 2 } });
    await fails('collection_add_row', { values: { a: 'x', b: 2, note: 'n' } });
    await fails('collection_add_row', { values: { a: 1, b: 2, note: 'x;y' } });
    await fails('collection_set_columns', { columns: [{ name: 'z', type: 'text' }] });
  });
});

describe('library', () => {
  it('keeps bookmark fields it does not know', async () => {
    const existing = { id: 'b1', title: 'A', url: 'https://a.example/', tags: [], color: 'red' };
    github.files.set('.kh/w.bookmarks.json', JSON.stringify({ bookmarks: [existing] }));
    await ok('bookmark_save', { id: 'b1', pinned: true });
    const { bookmark } = await ok('bookmark_save', { url: 'https://b.example', tags: ['x'] });
    expect(bookmark).toMatchObject({ title: 'https://b.example/', url: 'https://b.example/' });
    const saved = JSON.parse(github.files.get('.kh/w.bookmarks.json') as string);
    expect(saved.bookmarks[1]).toMatchObject({ ...existing, pinned: true });
    await fails('bookmark_save', { url: 'https://a.example' });
    await fails('bookmark_save', { url: 'javascript:alert(1)' });
  });

  it('saves pages for later and marks them read', async () => {
    await create('read_later');
    const { id } = await ok('read_later_add', { url: 'https://a.example/x', title: 'X' });
    await ok('read_later_mark', { id });
    expect((await read()).entries).toEqual([]);
    await ok('read_later_mark', { id, read: false });
    expect((await read()).entries).toMatchObject([{ id, title: 'X', status: 'new' }]);
  });

  it('adds and edits prompts and commands', async () => {
    await create('prompts', 'p');
    await ok('prompt_save', { title: 'Summary', body: 'Sum up\n## {{text}}', tags: ['ai'] });
    const [prompt] = (await read('p')).entries;
    await ok('prompt_save', { id: prompt.id, title: 'Short summary' });
    expect((await read('p')).entries).toMatchObject([
      { title: 'Short summary', body: 'Sum up\n## {{text}}', tags: ['ai'] },
    ]);

    await create('commands', 'c');
    await ok('command_save', { title: 'List', command: 'ls -la', note: 'all files' });
    const [command] = (await read('c')).entries;
    await ok('command_save', { id: command.id, command: 'ls -l' });
    expect((await read('c')).entries).toMatchObject([
      { title: 'List', command: 'ls -l', note: 'all files' },
    ]);
    expect(github.files.get('.kh/c.commands.md')).toMatch(/^# Commands\n/);
  });

  it('adds world clocks and feeds once', async () => {
    await create('timezones', 't');
    await ok('world_clock_add', { time_zone: 'Asia/Tokyo' });
    expect((await read('t')).entries).toMatchObject([
      { timeZone: 'Asia/Tokyo', cities: ['Tokyo'], localTime: '2027-01-02 08:30' },
    ]);
    expect(github.files.get('.kh/t.timezones.json')).toContain('"+09:00"');
    await fails('world_clock_add', { time_zone: 'Asia/Tokyo' });
    await fails('world_clock_add', { time_zone: 'Mars/Base' });

    await create('rss', 'r');
    await ok('rss_add_feed', { url: 'https://a.example/feed.xml' });
    await fails('rss_add_feed', { url: 'https://a.example/feed.xml' });
  });

  it('changes settings and keeps the rest', async () => {
    await create('board_overview', 'o');
    const before = (await read('o')).settings;
    await ok('board_overview_update', { overdue_days: 9, scope: 'personal' });
    expect((await read('o')).settings).toEqual({ ...before, overdueDays: 9, scope: 'personal' });
  });

  it('saves palette entries', async () => {
    await create('palette_settings', 'command-palette');
    const path = '.kh/command-palette.settings.json';
    const entry = { section: 'tools', name: 'Jira', url: 'https://jira.example/browse/{query}' };
    await fails('palette_save_entry', entry);
    await ok('palette_save_entry', { ...entry, prefix: 'j9' });
    await ok('palette_save_entry', { ...entry, description: 'Tickets' });
    const tools = (await read(path)).settings.tools.filter((t: Result) => t.name === 'Jira');
    expect(tools).toMatchObject([{ prefix: 'j9', description: 'Tickets' }]);
    await ok('delete_entry', { file: path, id: 'tools/Jira' });
  });
});
