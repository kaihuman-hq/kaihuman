/** The widget file types: how to recognise one, and what a new file starts with. */
import {
  DEFAULT_BOARD_OVERVIEW_CONFIG,
  emptyVacation,
  parseTravel,
  serializeBoardOverviewConfig,
  serializeTravel,
  serializeVacation,
} from '@kaihuman/formats';
import { ToolError } from './errors.js';

interface KindSpec {
  suffix: string;
  /** Shown to the agent in `list_widgets`. */
  label: string;
  starter: string;
  /** A JSON file is never rewritten when it does not parse: the edit would drop its content. */
  json?: true;
}

export const KINDS = {
  todos: { suffix: '.todos.md', label: 'Todo list', starter: '' },
  action_log: {
    suffix: '.actionlog.md',
    label: 'Action log',
    starter: '---\n---\n\n# Action Log\n\n',
  },
  habit: { suffix: '.habit.csv', label: 'Habit tracker', starter: 'iso date;goal reached\n' },
  time_tracking: {
    suffix: '.timetracking.csv',
    label: 'Time tracking',
    starter: 'iso date;time\n',
  },
  events: {
    suffix: '.events.csv',
    label: 'Events and birthdays',
    starter: 'name;type;start iso date;end iso date\n',
  },
  vacation: {
    suffix: '.vacation.json',
    label: 'Vacation plan with candidate destinations',
    starter: serializeVacation(emptyVacation()),
    json: true,
  },
  travel: {
    suffix: '.travel.json',
    label: 'Trips with flights, trains, hotels, …',
    starter: serializeTravel(parseTravel('')),
    json: true,
  },
  budget: {
    suffix: '.budget.csv',
    label: 'Budget',
    starter: 'name;account;category;date;value\n',
  },
  bookmarks: {
    suffix: '.bookmarks.json',
    label: 'Bookmarks',
    starter: '{\n  "bookmarks": [],\n  "updatedAt": ""\n}\n',
    json: true,
  },
  read_later: {
    suffix: '.readitlater.json',
    label: 'Read-it-later list',
    starter: '{\n  "items": []\n}',
    json: true,
  },
  stocks: {
    suffix: '.stocks.csv',
    label: 'Portfolio value over time',
    starter: 'timestamp,current value,invest\n',
  },
  consumption: {
    suffix: '.consumption.csv',
    label: 'Meter readings (electricity, water, …)',
    starter: 'created\n',
  },
  data_collection: {
    suffix: '.data-collection.csv',
    label: 'Custom data collection',
    starter: 'name::created,type::auto:date;name::Value,type::number,unit::#\n',
  },
  prompts: { suffix: '.prompts.md', label: 'Prompt library', starter: '# Prompts\n' },
  commands: { suffix: '.commands.md', label: 'Shell command library', starter: '# Commands\n' },
  timezones: {
    suffix: '.timezones.json',
    label: 'World clocks',
    starter: '{\n  "timezones": []\n}',
    json: true,
  },
  rss: {
    suffix: '.rss.json',
    label: 'RSS feeds',
    starter: '{\n  "feedOptions": [],\n  "readLater": []\n}',
    json: true,
  },
  board_overview: {
    suffix: '.board-overview.json',
    label: 'Counts over all todo lists',
    starter: serializeBoardOverviewConfig(DEFAULT_BOARD_OVERVIEW_CONFIG),
    json: true,
  },
  palette_settings: {
    suffix: 'command-palette.settings.json',
    label: 'Command palette search engines, assistants and link tools',
    // Empty means the built-in defaults; see `readPaletteSettings`.
    starter: '{}\n',
    json: true,
  },
} as const satisfies Record<string, KindSpec>;

export type Kind = keyof typeof KINDS;
export const KIND_NAMES = Object.keys(KINDS) as [Kind, ...Kind[]];

export const kindSpec = (kind: Kind): KindSpec => KINDS[kind];

export const kindOf = (path: string): Kind | undefined =>
  KIND_NAMES.find((kind) => path.endsWith(KINDS[kind].suffix));

/** `.kh/home/garden.todos.md` → `garden`. */
export const widgetName = (path: string, kind: Kind): string => {
  const file = path.slice(path.lastIndexOf('/') + 1);
  return file.slice(0, -KINDS[kind].suffix.length) || file;
};

/** Refuses a JSON file that does not parse, which the formats' tolerant readers see as empty. */
export function assertReadable(path: string, kind: Kind, content: string): void {
  if (!kindSpec(kind).json || !content.trim()) return;
  try {
    JSON.parse(content);
  } catch {
    throw new ToolError(`${path} is not valid JSON, so it was left alone. Fix it in the console.`);
  }
}

/** `Büro Notes!` → `buro-notes`, the file-name rule of the other apps. */
export const slugify = (input: string): string =>
  input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
