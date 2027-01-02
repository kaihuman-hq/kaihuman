/**
 * How each widget file looks to an agent: its entries with an id each, and deleting one by id.
 * Parsing and serialising stay in `@kaihuman/formats`, shared with the console and the apps.
 */
import {
  type ActionLogEntry,
  calculateStats,
  deleteDestination,
  deleteItem,
  deleteStep,
  deleteTrip,
  dueStatus,
  type EventEntry,
  formatRepeat,
  getUpcomingEvents,
  isCheckedIn,
  localDate,
  parseActionLog,
  parseBoardOverviewConfig,
  parseCommands,
  parseEvents,
  parseHabitData,
  parsePrompts,
  parseReadItLaterForWrite,
  parseRssConfig,
  parseTimeTracking,
  parseTimezones,
  parseTodos,
  parseTravel,
  parseVacation,
  readPaletteSettings,
  removeMilestone,
  removeRssFeed,
  serializeActionLog,
  serializeEvents,
  serializePaletteSettings,
  serializePrompts,
  serializeReadItLater,
  serializeRssConfig,
  serializeTimezones,
  serializeTodos,
  serializeTravel,
  serializeVacation,
  type TodoData,
  type TodoItem,
  totalCost,
} from '@kaihuman/formats';
import {
  getYearlyStats,
  parseConsumption,
  removeColumn,
  serializeConsumption,
} from '@kaihuman/formats/consumption';
import { getStats, parseStocks, serializeStocks } from '@kaihuman/formats/stocks';
import type { Clock } from './clock.js';
import { ToolError } from './errors.js';
import type { Kind } from './kinds.js';
import { rowIds } from './row-id.js';

// ─── Ids ─────────────────────────────────────────────────────────────────────

const gone = (id: string): ToolError =>
  new ToolError(`There is no entry “${id}” in this file any more. Read the widget again for ids.`);

/** The position of `id` in `ids`, or a `ToolError` telling the agent to read again. */
export const indexOfId = (ids: readonly string[], id: string): number => {
  const index = ids.indexOf(id);
  if (index < 0) throw gone(id);
  return index;
};

const without = <T>(list: readonly T[], index: number): T[] => list.filter((_, i) => i !== index);

export const todoIds = (items: readonly TodoItem[]): string[] => {
  // Todos written before stable ids existed are named by their text and creation time.
  const fallback = rowIds(items.map((i) => `${i.createdAt ?? ''}|${i.text}`));
  return items.map((item, i) => item.todoId ?? (fallback[i] as string));
};

export const logIds = (entries: readonly ActionLogEntry[]): string[] =>
  rowIds(entries.map((e) => `${e.timestamp}|${e.description}`));

export const eventIds = (entries: readonly EventEntry[]): string[] =>
  rowIds(entries.map((e) => `${e.name};${e.type};${e.startDate};${e.endDate}`));

/** Prompts and commands are named by title, so editing the text keeps the id. */
export const sectionIds = (entries: readonly { title: string }[]): string[] =>
  rowIds(entries.map((e) => e.title));

/** Hand-written travel and vacation entries may lack an id; the parser would invent a new one each time. */
export function withIds(content: string): string {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return content;
  }
  const visit = (value: unknown): unknown => {
    if (typeof value !== 'object' || value === null) return value;
    const out: Record<string, unknown> = { ...(value as Record<string, unknown>) };
    for (const key of ['destinations', 'trips', 'steps']) {
      const list = out[key];
      if (!Array.isArray(list)) continue;
      const ids = rowIds(list.map((entry) => JSON.stringify(entry)));
      out[key] = list.map((entry, i) => {
        const next = visit(entry);
        return typeof next === 'object' && next !== null && !(next as { id?: unknown }).id
          ? { ...next, id: ids[i] }
          : next;
      });
    }
    return out;
  };
  return Array.isArray(raw) ? content : JSON.stringify(visit(raw));
}

export const parseVacationFile = (content: string) => parseVacation(withIds(content));
export const parseTravelFile = (content: string) => parseTravel(withIds(content));

// ─── Bookmarks ───────────────────────────────────────────────────────────────

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  tags: string[];
  pinned: boolean;
}

type RawBookmark = Partial<Bookmark> & Record<string, unknown>;

/** The file as written: fields this worker does not know are carried through every edit. */
export function readBookmarks(content: string): { raw: RawBookmark[]; ids: string[] } {
  const parsed = content.trim() ? (JSON.parse(content) as { bookmarks?: unknown } | null) : null;
  const raw = (Array.isArray(parsed?.bookmarks) ? parsed.bookmarks : []).filter(
    (b): b is RawBookmark => typeof b === 'object' && b !== null,
  );
  const fallback = rowIds(raw.map((b) => String(b.url)));
  return { raw, ids: raw.map((b, i) => b.id || (fallback[i] as string)) };
}

export const writeBookmarks = (bookmarks: RawBookmark[], now: Date): string =>
  `${JSON.stringify({ bookmarks, updatedAt: now.toISOString() }, null, 2)}\n`;

// ─── Line-based files ────────────────────────────────────────────────────────

/** Rows of a file with one header line; edits leave every other line exactly as it is. */
export function dataLines(content: string): { header: string; rows: string[] } {
  const lines = content.split(/\r?\n/).filter((line) => line.trim());
  return { header: lines[0] ?? '', rows: lines.slice(1) };
}

const joinLines = (header: string, rows: readonly string[]): string =>
  `${[header, ...rows].join('\n')}\n`;

export const BUDGET_HEADER = 'name;account;category;date;value';

/** Budget files may miss the header; every line is then a transaction. */
export function budgetLines(content: string): string[] {
  const { header, rows } = dataLines(content);
  return !header || header.trim().startsWith('name;') ? rows : [header, ...rows];
}

export interface CollectionColumn {
  name: string;
  type: string;
  unit?: string;
}

/** `name::Value,type::number,unit::kg;…` */
export function collectionColumns(header: string): CollectionColumn[] {
  return header.split(';').flatMap((cell) => {
    const fields = new Map(
      cell.split(',').map((part) => {
        const at = part.indexOf('::');
        return [part.slice(0, at).trim(), part.slice(at + 2)] as const;
      }),
    );
    const name = fields.get('name');
    const unit = fields.get('unit');
    return name ? [{ name, type: fields.get('type') ?? 'text', ...(unit && { unit }) }] : [];
  });
}

/** Rows use `;` like the header, but spreadsheet exports use `,`. */
export const collectionSeparator = (columns: number, rows: readonly string[]): ';' | ',' =>
  columns > 1 && rows[0]?.split(',').length === columns ? ',' : ';';

// ─── Reading ─────────────────────────────────────────────────────────────────

export interface ReadOptions {
  query?: string;
  /** Done and rejected todos, read items, past events. */
  includeDone?: boolean;
  limit: number;
}

interface Listed {
  entries: unknown[];
  /** Matches before `limit`. */
  total: number;
}

const listed = (entries: readonly unknown[], { query, limit }: ReadOptions): Listed => {
  const needle = query?.trim().toLowerCase();
  const matches = needle
    ? entries.filter((e) => JSON.stringify(e).toLowerCase().includes(needle))
    : entries;
  return { entries: matches.slice(0, limit), total: matches.length };
};

const isOpen = (item: TodoItem): boolean =>
  item.status === 'backlog' || item.status === 'in-progress';

export const todoView = (data: TodoData, item: TodoItem, id: string, clock: Clock) => ({
  id,
  text: item.text,
  status: item.status,
  ...(item.tags.length > 0 && { tags: item.tags }),
  ...(item.priority && { priority: item.priority }),
  ...(item.dueDate && {
    due: item.dueTime ? `${item.dueDate}T${item.dueTime}` : item.dueDate,
    dueStatus: dueStatus(item, clock.wall.getTime()),
  }),
  ...(item.repeat && { repeat: formatRepeat(item.repeat) }),
  ...(item.milestoneId && {
    milestone: data.milestones.find((m) => m.id === item.milestoneId)?.name ?? item.milestoneId,
  }),
  ...(item.prompt && { prompt: item.prompt }),
});

/** Newest first; `slice` keeps the file's own array untouched. */
const reversed = <T>(list: readonly T[]): T[] => [...list].reverse();

/** A widget file as plain data: a summary where the widget shows one, and its entries. */
export function readEntries(
  kind: Kind,
  content: string,
  clock: Clock,
  options: ReadOptions,
): Record<string, unknown> {
  switch (kind) {
    case 'todos': {
      const data = parseTodos(content);
      const ids = todoIds(data.items);
      const rows = data.items.flatMap((item, i) =>
        options.includeDone || isOpen(item) ? [todoView(data, item, ids[i] as string, clock)] : [],
      );
      return {
        open: data.items.filter(isOpen).length,
        ...(data.milestones.length > 0 && { milestones: data.milestones }),
        ...listed(rows, options),
      };
    }
    case 'action_log': {
      const { entries } = parseActionLog(content);
      const ids = logIds(entries);
      const rows = reversed(
        entries.map((e, i) => ({ id: ids[i], time: e.timestamp, text: e.description })),
      ).sort((a, b) => b.time.localeCompare(a.time));
      return { ...listed(rows, options) };
    }
    case 'habit': {
      const data = parseHabitData(content);
      const days = data.entries.filter((e) => e.reached).map((e) => e.date);
      return {
        checkedInToday: isCheckedIn(content, clock.today),
        ...calculateStats(data, clock.wall),
        ...listed(days.sort().reverse(), options),
      };
    }
    case 'time_tracking': {
      const { entries } = parseTimeTracking(content);
      const today = entries.find((e) => e.date === clock.today);
      const last = today?.intervals.at(-1);
      return {
        running: last && !last.end ? { since: last.start } : false,
        ...listed(entries, options),
      };
    }
    case 'events': {
      const data = parseEvents(content);
      const ids = eventIds(data.entries);
      const upcoming = getUpcomingEvents(data, data.entries.length, clock.wall);
      const rows = upcoming.map((u) => ({
        id: ids[data.entries.indexOf(u.entry)],
        ...u.entry,
        next: localDate(u.date),
        daysUntil: u.daysUntil,
      }));
      const shown = new Set(upcoming.map((u) => u.entry));
      const past = data.entries.flatMap((e, i) => (shown.has(e) ? [] : [{ id: ids[i], ...e }]));
      return { ...listed(options.includeDone ? [...rows, ...past] : rows, options) };
    }
    case 'vacation': {
      const { version: _v, destinations, ...vacation } = parseVacationFile(content);
      return { vacation, ...listed(destinations, options) };
    }
    case 'travel': {
      const doc = parseTravelFile(content);
      return {
        currency: doc.currency,
        totalCost: totalCost(doc),
        ...listed(doc.trips, options),
      };
    }
    case 'budget': {
      const lines = budgetLines(content);
      const ids = rowIds(lines);
      const rows = lines
        .map((line, i) => {
          const [name, account, category, date = '', value] = line.split(';');
          return { id: ids[i], name, account, category, date, value: Number(value) || 0 };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      return { ...listed(rows, options) };
    }
    case 'bookmarks': {
      const { raw, ids } = readBookmarks(content);
      const rows = raw.map((b, i) => ({
        id: ids[i],
        title: b.title,
        url: b.url,
        tags: b.tags,
        ...(b.pinned && { pinned: true }),
      }));
      return { ...listed(rows, options) };
    }
    case 'read_later': {
      const items = parseReadItLaterForWrite(content)
        .items.filter((i) => options.includeDone || i.status === 'new')
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(({ id, name, url, status, tags, summary }) => ({
          id,
          title: name,
          url,
          status,
          tags,
          ...(summary && { summary }),
        }));
      return { ...listed(items, options) };
    }
    case 'stocks': {
      const entries = parseStocks(content);
      const ids = stockIds(content);
      const rows = reversed(
        entries.map((e, i) => ({
          id: ids[i],
          time: e.timestamp.toISOString().slice(0, 19),
          value: e.value,
          invest: e.invest,
        })),
      );
      return { stats: getStats(entries), ...listed(rows, options) };
    }
    case 'consumption': {
      const { data } = parseConsumption(content);
      const meters = data.columns.map(({ key, title, unit, yearlyTarget }) => ({
        meter: key,
        title,
        unit,
        ...(yearlyTarget > 0 && { yearlyTarget }),
      }));
      const rows = reversed(data.entries.filter((e) => !e.interpolated)).map((e) => ({
        date: e.date,
        // A blank reading is NaN, which JSON would show as null.
        readings: Object.fromEntries(
          Object.entries(e.readings).filter(([, v]) => Number.isFinite(v)),
        ),
      }));
      const years = getYearlyStats(data).map((y) => ({ year: y.year, used: y.totalByKey }));
      return { meters, years, ...listed(rows, options) };
    }
    case 'data_collection': {
      const { header, rows } = dataLines(content);
      const columns = collectionColumns(header);
      const sep = collectionSeparator(columns.length, rows);
      const ids = rowIds(rows);
      const entries = reversed(
        rows.map((row, i) => {
          const cells = row.trim().split(sep);
          return {
            id: ids[i],
            values: Object.fromEntries(columns.map((c, ci) => [c.name, cells[ci] ?? ''])),
          };
        }),
      );
      return { columns, ...listed(entries, options) };
    }
    case 'prompts': {
      const prompts = parsePrompts(content);
      const ids = sectionIds(prompts);
      return {
        ...listed(
          prompts.map((p, i) => ({ id: ids[i], ...p })),
          options,
        ),
      };
    }
    case 'commands': {
      // Ids come from all sections: `parseCommands` leaves out the ones without a command.
      const ids = sectionIds(parsePrompts(content));
      const sections = parsePrompts(content);
      const rows = sections.flatMap((section, i) => {
        const [command] = parseCommands(serializePrompts([section]));
        return command ? [{ id: ids[i], ...command }] : [];
      });
      return { ...listed(rows, options) };
    }
    case 'timezones':
      return {
        ...listed(
          parseTimezones(content).timezones.map(({ id, name, cities }) => ({
            id,
            timeZone: name,
            cities,
            localTime: localTimeIn(name, clock.now),
          })),
          options,
        ),
      };
    case 'rss':
      return {
        ...listed(
          parseRssConfig(content).feedOptions.map(({ id, url }) => ({ id, url })),
          options,
        ),
      };
    case 'board_overview':
      return { settings: parseBoardOverviewConfig(content) };
    case 'palette_settings':
      return { settings: readPaletteSettings(content).settings };
  }
}

const localTimeIn = (timeZone: string, now: Date): string | null => {
  try {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(now);
  } catch {
    return null;
  }
};

export const stockIds = (content: string): string[] =>
  rowIds(parseStocks(content).map((e) => `${e.timestamp.toISOString()}|${e.value}|${e.invest}`));

// ─── Deleting ────────────────────────────────────────────────────────────────

/** Kinds whose entries `delete_entry` can remove. The others are undone by their own tool. */
export const DELETABLE = [
  'todos',
  'action_log',
  'events',
  'vacation',
  'travel',
  'budget',
  'bookmarks',
  'read_later',
  'stocks',
  'consumption',
  'data_collection',
  'prompts',
  'commands',
  'timezones',
  'rss',
  'palette_settings',
] as const satisfies readonly Kind[];

/** The file without the entry `id` names. */
export function deleteEntry(kind: Kind, content: string, id: string, clock: Clock): string {
  switch (kind) {
    case 'todos': {
      const data = parseTodos(content);
      if (data.milestones.some((m) => m.id === id))
        return serializeTodos(removeMilestone(data, id));
      const index = indexOfId(todoIds(data.items), id);
      return serializeTodos({ ...data, items: without(data.items, index) });
    }
    case 'action_log': {
      const data = parseActionLog(content);
      const index = indexOfId(logIds(data.entries), id);
      return serializeActionLog({ ...data, entries: without(data.entries, index) });
    }
    case 'events': {
      const { entries } = parseEvents(content);
      return serializeEvents({ entries: without(entries, indexOfId(eventIds(entries), id)) });
    }
    case 'vacation': {
      const doc = parseVacationFile(content);
      if (!doc.destinations.some((d) => d.id === id)) throw gone(id);
      return serializeVacation(deleteDestination(doc, id));
    }
    case 'travel': {
      const doc = parseTravelFile(content);
      if (doc.trips.some((t) => t.id === id)) return serializeTravel(deleteTrip(doc, id));
      const trip = doc.trips.find((t) => t.steps.some((s) => s.id === id));
      if (!trip) throw gone(id);
      return serializeTravel(deleteStep(doc, trip.id, id));
    }
    case 'budget': {
      const lines = budgetLines(content);
      return joinLines(BUDGET_HEADER, without(lines, indexOfId(rowIds(lines), id)));
    }
    case 'bookmarks': {
      const { raw, ids } = readBookmarks(content);
      return writeBookmarks(without(raw, indexOfId(ids, id)), clock.now);
    }
    case 'read_later': {
      const config = parseReadItLaterForWrite(content);
      if (!config.items.some((i) => i.id === id)) throw gone(id);
      return serializeReadItLater(deleteItem(config, id));
    }
    case 'stocks': {
      const index = indexOfId(stockIds(content), id);
      return serializeStocks(without(parseStocks(content), index));
    }
    case 'consumption': {
      const { data } = parseConsumption(content);
      const recorded = { ...data, entries: data.entries.filter((e) => !e.interpolated) };
      if (data.columns.some((c) => c.key === id)) {
        return serializeConsumption(removeColumn(recorded, id));
      }
      if (!recorded.entries.some((e) => e.date === id)) throw gone(id);
      return serializeConsumption({
        ...recorded,
        entries: recorded.entries.filter((e) => e.date !== id),
      });
    }
    case 'data_collection': {
      const { header, rows } = dataLines(content);
      return joinLines(header, without(rows, indexOfId(rowIds(rows), id)));
    }
    case 'prompts':
    case 'commands': {
      const sections = parsePrompts(content);
      const next = serializePrompts(without(sections, indexOfId(sectionIds(sections), id)));
      return kind === 'commands' ? asCommands(next) : next;
    }
    case 'timezones': {
      const data = parseTimezones(content);
      if (!data.timezones.some((t) => t.id === id)) throw gone(id);
      return serializeTimezones({
        ...data,
        timezones: data.timezones.filter((t) => t.id !== id),
      });
    }
    case 'rss': {
      const config = parseRssConfig(content);
      if (!config.feedOptions.some((f) => f.id === id)) throw gone(id);
      return serializeRssConfig(removeRssFeed(config, id));
    }
    case 'palette_settings': {
      const { settings } = readPaletteSettings(content);
      const [section, name] = splitPaletteId(id);
      const list = settings[section] as { name: string }[];
      const index = list.findIndex((e) => e.name === name);
      if (index < 0) throw gone(id);
      return serializePaletteSettings({ ...settings, [section]: without(list, index) });
    }
    case 'habit':
    case 'time_tracking':
    case 'board_overview':
      throw new ToolError(
        'Entries of this widget are not deleted one by one: use habit_check_in with done=false, or time_set_day.',
      );
  }
}

export const PALETTE_SECTIONS = ['searchEngines', 'assistants', 'tools'] as const;
export type PaletteSection = (typeof PALETTE_SECTIONS)[number];

/** `tools/npm`: palette entries have no id, and names are unique in practice. */
function splitPaletteId(id: string): [PaletteSection, string] {
  const at = id.indexOf('/');
  const section = PALETTE_SECTIONS.find((s) => s === id.slice(0, at));
  if (!section) throw new ToolError('Name a palette entry as “searchEngines/Google”.');
  return [section, id.slice(at + 1)];
}

/** `serializePrompts` writes the prompts' title; commands files have their own. */
export const asCommands = (content: string): string =>
  content.replace(/^# Prompts\n/, '# Commands\n');
