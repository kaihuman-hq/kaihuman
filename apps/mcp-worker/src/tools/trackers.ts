/** Habits, time tracking, budget, portfolio, meters and custom data collections. */
import {
  checkIn,
  type DayEntry,
  type Interval,
  parseHabitData,
  parseTimeTracking,
  serializeHabitData,
  serializeTimeTracking,
  toggleStartStop,
} from '@kaihuman/formats';
import {
  addColumn,
  addConsumptionEntry,
  parseConsumption,
  serializeConsumption,
} from '@kaihuman/formats/consumption';
import { addEntry } from '@kaihuman/formats/stocks';
import { z } from 'zod';
import type { Clock } from '../clock.js';
import {
  BUDGET_HEADER,
  budgetLines,
  collectionColumns,
  collectionSeparator,
  dataLines,
} from '../entries.js';
import { ToolError } from '../errors.js';
import { AMOUNT, DATE, FILE, LINE, TIME, type ToolContext, tool } from './toolkit.js';

/** The ids of the console's category picker; other ids would count as spending under no label. */
const BUDGET_CATEGORIES = [
  'earnings',
  'transport',
  'food',
  'pocket-money',
  'education',
  'entertainment',
  'savings',
  'hobby',
  'running-costs',
  'insurance',
  'loan',
  'tax',
  'invest',
  'other-income',
  'other-outcome',
] as const;

const minutes = (time: string): number => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
};
const clockTime = (total: number): string =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

/** Sorted, each ending after it starts and none overlapping; only the last may still run. */
function checkIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => minutes(a.start) - minutes(b.start));
  sorted.forEach((interval, i) => {
    const next = sorted[i + 1];
    if (interval.end && minutes(interval.end) <= minutes(interval.start)) {
      throw new ToolError(`${interval.start}–${interval.end} ends before it starts.`);
    }
    if (next && (!interval.end || minutes(interval.end) > minutes(next.start))) {
      throw new ToolError(`The interval from ${interval.start} overlaps ${next.start}.`);
    }
  });
  return sorted;
}

const withDay = (entries: readonly DayEntry[], date: string, intervals: Interval[]): DayEntry[] => [
  ...entries.filter((e) => e.date !== date),
  ...(intervals.length > 0 ? [{ date, intervals }] : []),
];

const dayOf = (content: string, date: string): Interval[] =>
  parseTimeTracking(content).entries.find((e) => e.date === date)?.intervals ?? [];

const running = (content: string, clock: Clock): Interval | undefined => {
  const last = dayOf(content, clock.today).at(-1);
  return last && !last.end ? last : undefined;
};

/** Columns separated by `;` have no quoting, so a value cannot hold one. */
const cell = (value: string, field: string, separator = ';'): string => {
  if (value.includes(';') || value.includes(separator)) {
    throw new ToolError(`"${field}" cannot contain “${separator}”.`);
  }
  return value;
};

export function registerTrackerTools(ctx: ToolContext): void {
  const { workspace } = ctx;
  const { clock } = workspace;

  tool(
    ctx,
    'habit_check_in',
    'write',
    'Check in a habit',
    'Marks a habit as done for a day, or takes the check-in back with done=false.',
    {
      file: FILE,
      date: DATE.optional().describe('Left out: today'),
      done: z.boolean().default(true),
    },
    async ({ file, date = clock.today, done }) => {
      if (date > clock.today) throw new ToolError('You can only check in today or earlier.');
      const saved = await workspace.edit(
        'habit',
        file,
        done ? 'check in' : 'undo a check-in',
        (content) => {
          const { entries } = parseHabitData(content);
          if (entries.some((e) => e.date === date && e.reached) === done) return content;
          if (done) return checkIn(content, date);
          return serializeHabitData({
            entries: entries.map((e) => (e.date === date ? { ...e, reached: false } : e)),
          });
        },
      );
      return { ...saved, date, done };
    },
  );

  tool(
    ctx,
    'timer_start',
    'write',
    'Start the timer',
    'Clocks in now. Does nothing when the timer already runs.',
    { file: FILE },
    async ({ file }) =>
      workspace.edit('time_tracking', file, 'start the timer', (content) =>
        running(content, clock)
          ? content
          : serializeTimeTracking(toggleStartStop(parseTimeTracking(content), clock.wall)),
      ),
  );

  tool(
    ctx,
    'timer_stop',
    'write',
    'Stop the timer',
    'Clocks out now.',
    { file: FILE },
    async ({ file }) =>
      workspace.edit('time_tracking', file, 'stop the timer', (content) => {
        if (!running(content, clock)) throw new ToolError('No timer is running today.');
        return serializeTimeTracking(toggleStartStop(parseTimeTracking(content), clock.wall));
      }),
  );

  tool(
    ctx,
    'time_add',
    'write',
    'Add worked time',
    'Adds one interval that was worked, such as 09:00 to 12:30.',
    { file: FILE, date: DATE.optional().describe('Left out: today'), start: TIME, end: TIME },
    async ({ file, date = clock.today, start, end }) =>
      workspace.edit('time_tracking', file, 'add time', (content) => {
        const intervals = checkIntervals([...dayOf(content, date), { start, end }]);
        const { entries } = parseTimeTracking(content);
        return serializeTimeTracking({ entries: withDay(entries, date, intervals) });
      }),
  );

  tool(
    ctx,
    'time_add_break',
    'write',
    'Add a break',
    'Takes a break out of the day’s last finished interval that is long enough.',
    {
      file: FILE,
      minutes: z.number().int().min(1).max(600),
      date: DATE.optional().describe('Left out: today'),
    },
    async ({ file, minutes: length, date = clock.today }) =>
      workspace.edit('time_tracking', file, 'add a break', (content) => {
        const intervals = dayOf(content, date);
        const at = intervals.findLastIndex(
          (i) => i.end && minutes(i.end) - minutes(i.start) > length,
        );
        const target = intervals[at];
        if (!target?.end) {
          throw new ToolError(`No finished interval on ${date} is longer than ${length} minutes.`);
        }
        const from = minutes(target.start);
        const pause = from + Math.floor((minutes(target.end) - from - length) / 2);
        // `clockTime(from)` equal to the pause start would leave an empty first half.
        const split = [
          { start: target.start, end: clockTime(pause) },
          { start: clockTime(pause + length), end: target.end },
        ].filter((i) => i.start !== i.end);
        const { entries } = parseTimeTracking(content);
        return serializeTimeTracking({
          entries: withDay(entries, date, intervals.toSpliced(at, 1, ...split)),
        });
      }),
  );

  tool(
    ctx,
    'time_set_day',
    'delete',
    'Correct a day’s time',
    'Replaces every interval of one day; an empty list removes the day. Read the widget first.',
    {
      file: FILE,
      date: DATE,
      intervals: z
        .array(z.strictObject({ start: TIME, end: TIME.optional() }))
        .max(50)
        .describe('Leave out the last end only for a timer that still runs today'),
    },
    async ({ file, date, intervals }) => {
      const checked = checkIntervals(intervals);
      if (date !== clock.today && checked.some((i) => !i.end)) {
        throw new ToolError('Only today can have an interval without an end.');
      }
      return workspace.edit('time_tracking', file, 'correct a day', (content) =>
        serializeTimeTracking({
          entries: withDay(parseTimeTracking(content).entries, date, checked),
        }),
      );
    },
  );

  tool(
    ctx,
    'budget_add',
    'write',
    'Add a budget entry',
    'Adds income or spending. The widget shows only the latest entry per name, account and category.',
    {
      file: FILE,
      name: LINE,
      account: LINE.describe('Use an account that is already in the widget when one fits'),
      category: z.enum(BUDGET_CATEGORIES).describe('earnings and other-income are money in'),
      amount: AMOUNT.nonnegative().describe('Positive for income and spending alike'),
      date: DATE.optional().describe('Left out: today'),
    },
    async ({ file, name, account, category, amount, date = clock.today }) =>
      workspace.edit('budget', file, 'add a budget entry', (content) => {
        const row = [cell(name, 'name'), cell(account, 'account'), category, date, amount].join(
          ';',
        );
        return `${[BUDGET_HEADER, ...budgetLines(content), row].join('\n')}\n`;
      }),
  );

  tool(
    ctx,
    'stocks_add',
    'write',
    'Add a portfolio value',
    'Records what the portfolio is worth, and the amount newly invested since the last entry.',
    {
      file: FILE,
      value: AMOUNT.nonnegative(),
      invested: AMOUNT.nonnegative().default(0).describe('New money only, not the total'),
      date: DATE.optional().describe('Left out: now'),
    },
    async ({ file, value, invested, date }) =>
      workspace.edit('stocks', file, 'add a portfolio value', (content) =>
        addEntry(content, value, invested, date ? new Date(`${date}T00:00:00Z`) : clock.wall),
      ),
  );

  tool(
    ctx,
    'meter_add_reading',
    'write',
    'Add a meter reading',
    'Records the number shown on one or more meters, not the amount used.',
    {
      file: FILE,
      date: DATE.optional().describe('Left out: today'),
      readings: z
        .record(z.string().max(200), AMOUNT.nonnegative())
        .describe('By meter key or title, e.g. {"Electricity": 28376.4}'),
    },
    async ({ file, date = clock.today, readings }) =>
      workspace.edit('consumption', file, 'add a meter reading', (content) => {
        const { data } = parseConsumption(content);
        const values: Record<string, number> = Object.fromEntries(
          data.columns.map((c) => [c.key, Number.NaN]),
        );
        for (const [name, value] of Object.entries(readings)) {
          const wanted = name.toLowerCase();
          const column = data.columns.find(
            (c) => c.key.toLowerCase() === wanted || c.title.toLowerCase() === wanted,
          );
          if (!column) {
            const known = data.columns.map((c) => c.key).join(', ') || 'none, use meter_add';
            throw new ToolError(`There is no meter “${name}”. Meters: ${known}`);
          }
          values[column.key] = value;
        }
        if (Object.keys(readings).length === 0) throw new ToolError('Give at least one reading.');
        // Days the parser filled in are estimates; a real reading replaces them.
        const entries = data.entries.filter((e) => !e.interpolated);
        if (entries.some((e) => e.date === date)) {
          throw new ToolError(`There is already a reading for ${date}. Delete it first.`);
        }
        return serializeConsumption(addConsumptionEntry({ ...data, entries }, date, values));
      }),
  );

  tool(
    ctx,
    'meter_add',
    'write',
    'Add a meter',
    'Adds a meter, e.g. Gas in m³, to a consumption widget.',
    {
      file: FILE,
      name: LINE,
      unit: z.string().max(20).default(''),
      yearly_target: AMOUNT.nonnegative().default(0),
      higher_is_better: z.boolean().default(false).describe('True for e.g. solar feed-in'),
    },
    async ({ file, name, unit, yearly_target, higher_is_better }) =>
      workspace.edit('consumption', file, 'add a meter', (content) => {
        if (/[,[\];:"]/.test(name + unit)) {
          throw new ToolError('Names and units cannot contain , ; : " [ or ].');
        }
        const { data } = parseConsumption(content.trim() ? content : 'created');
        const key = name.replace(/\s+/g, '');
        if (data.columns.some((c) => c.key === key)) {
          throw new ToolError(`There already is a meter “${name}”.`);
        }
        const recorded = { ...data, entries: data.entries.filter((e) => !e.interpolated) };
        return serializeConsumption(
          addColumn(recorded, {
            key,
            title: name,
            unit: unit.trim(),
            yearlyTarget: yearly_target,
            higherIsBetter: higher_is_better,
          }),
        );
      }),
  );

  tool(
    ctx,
    'collection_add_row',
    'write',
    'Add a data collection row',
    'Adds a row to a custom data collection. Read the widget first for its columns; those whose type starts with “auto:” fill themselves.',
    {
      file: FILE,
      values: z
        .record(z.string().max(200), z.union([z.string().max(2000), AMOUNT]))
        .describe('By column name'),
    },
    async ({ file, values }) =>
      workspace.edit('data_collection', file, 'add a row', (content) => {
        const { header, rows } = dataLines(content);
        const columns = collectionColumns(header);
        if (columns.length === 0) throw new ToolError('This collection has no columns yet.');
        const input = columns.filter((c) => !c.type.startsWith('auto:'));
        const unknown = Object.keys(values).find((k) => !input.some((c) => c.name === k));
        if (unknown !== undefined) {
          const names = input.map((c) => c.name).join(', ');
          throw new ToolError(`There is no column “${unknown}” to fill in. Columns: ${names}`);
        }
        const separator = collectionSeparator(columns.length, rows);
        const filled = new Map<string, string>();
        for (const column of input) {
          const raw = String(values[column.name] ?? '')
            .replace(/\s+/g, ' ')
            .trim();
          if (!raw) throw new ToolError(`"${column.name}" is missing.`);
          if (column.type === 'number' && !Number.isFinite(Number(raw))) {
            throw new ToolError(`"${column.name}" must be a number.`);
          }
          if (column.type === 'date' && !DATE.safeParse(raw).success) {
            throw new ToolError(`"${column.name}" must be a date like ${clock.today}.`);
          }
          filled.set(column.name, cell(raw, column.name, separator));
        }
        const numbers = input
          .filter((c) => c.type === 'number')
          .map((c) => Number(filled.get(c.name)));
        const sum = numbers.reduce((a, b) => a + b, 0);
        const automatic: Record<string, string> = {
          'auto:date': clock.now.toISOString(),
          'auto:date:yesterday': new Date(clock.now.getTime() - 86_400_000).toISOString(),
          'auto:number:sum': String(sum),
          'auto:number:avg': String(numbers.length > 0 ? sum / numbers.length : 0),
        };
        const row = columns
          .map((c) => filled.get(c.name) ?? automatic[c.type] ?? '')
          .join(separator);
        return `${[header, ...rows, row].join('\n')}\n`;
      }),
  );

  tool(
    ctx,
    'collection_set_columns',
    'write',
    'Define data collection columns',
    'Sets the columns of a data collection that has no rows yet.',
    {
      file: FILE,
      columns: z
        .array(
          z.strictObject({
            name: LINE,
            type: z.enum([
              'text',
              'number',
              'date',
              'auto:date',
              'auto:date:yesterday',
              'auto:number:sum',
              'auto:number:avg',
            ]),
            unit: z.string().max(20).optional(),
          }),
        )
        .min(1)
        .max(30),
    },
    async ({ file, columns }) => {
      if (columns.some((c) => /[;,]|::/.test(c.name + (c.unit ?? '')))) {
        throw new ToolError('Column names and units cannot contain “;”, “,” or “::”.');
      }
      if (new Set(columns.map((c) => c.name)).size !== columns.length) {
        throw new ToolError('Two columns have the same name.');
      }
      return workspace.edit('data_collection', file, 'define the columns', (content) => {
        if (dataLines(content).rows.length > 0) {
          throw new ToolError('This collection has rows; change its columns in the console.');
        }
        const header = columns
          .map(
            (c) =>
              `name::${c.name},type::${c.type}${c.unit?.trim() ? `,unit::${c.unit.trim()}` : ''}`,
          )
          .join(';');
        return `${header}\n`;
      });
    },
  );
}
