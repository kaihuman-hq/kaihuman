/** Bookmarks, read-it-later, prompts, commands, world clocks, feeds and widget settings. */
import {
  addCommandEntry,
  addPromptEntry,
  addReadLaterEntry,
  addRssFeed,
  type BoardOverviewConfig,
  markAsNew,
  markAsRead,
  type PaletteToolSetting,
  parseBoardOverviewConfig,
  parseCommands,
  parsePrompts,
  parseReadItLaterForWrite,
  parseRssConfig,
  parseTimezones,
  readPaletteSettings,
  type SearchEngineSetting,
  searchEngineProblem,
  serializeBoardOverviewConfig,
  serializePaletteSettings,
  serializePrompts,
  serializeReadItLater,
  serializeRssConfig,
  serializeTimezones,
  toolProblem,
} from '@kaihuman/formats';
import { z } from 'zod';
import { isTimeZone } from '../clock.js';
import {
  asCommands,
  indexOfId,
  PALETTE_SECTIONS,
  readBookmarks,
  sectionIds,
  writeBookmarks,
} from '../entries.js';
import { ToolError } from '../errors.js';
import {
  FILE,
  ID,
  LINE,
  patchOf,
  required,
  TAGS,
  TEXT,
  type ToolContext,
  tool,
  URL_INPUT,
} from './toolkit.js';

const offsetOf = (timeZone: string, now: Date): string => {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(now)
    .find((p) => p.type === 'timeZoneName')?.value;
  return name?.replace('GMT', '') || '+00:00';
};

/** Replaces the section `id` names with the one section in `written`, or appends it. */
function putSection(content: string, id: string | undefined, written: string): string {
  const sections = parsePrompts(content);
  const added = parsePrompts(written);
  return serializePrompts(
    id
      ? sections.toSpliced(indexOfId(sectionIds(sections), id), 1, ...added)
      : [...sections, ...added],
  );
}

export function registerLibraryTools(ctx: ToolContext): void {
  const { workspace } = ctx;
  const { clock } = workspace;

  tool(
    ctx,
    'bookmark_save',
    'write',
    'Add or change a bookmark',
    'Without id a new bookmark is added (url needed). With id, only the given fields change.',
    {
      file: FILE,
      id: ID.optional(),
      url: URL_INPUT.optional(),
      title: LINE.optional(),
      tags: TAGS.optional().describe('Replaces all tags'),
      pinned: z.boolean().optional(),
    },
    async ({ file, id, url, ...fields }) => {
      let bookmark: unknown;
      const saved = await workspace.edit('bookmarks', file, 'save a bookmark', (content) => {
        const { raw, ids } = readBookmarks(content);
        const index = id ? indexOfId(ids, id) : -1;
        const href = url ? new URL(url).href : undefined;
        if (href && raw.some((b, i) => i !== index && sameUrl(b.url, href))) {
          throw new ToolError('That page is already bookmarked.');
        }
        const now = clock.now.toISOString();
        const patch = { ...patchOf(fields), ...(href && { url: href }), updatedAt: now };
        if (id) {
          const next = { ...raw[index], id, ...patch };
          bookmark = next;
          return writeBookmarks(raw.with(index, next), clock.now);
        }
        const next = {
          id: crypto.randomUUID(),
          title: required(href, 'url'),
          url: required(href, 'url'),
          tags: [],
          createdAt: now,
          useCount: 0,
          lastUsedAt: '',
          pinned: false,
          ...patch,
        };
        bookmark = next;
        return writeBookmarks([next, ...raw], clock.now);
      });
      return { ...saved, bookmark };
    },
  );

  tool(
    ctx,
    'read_later_add',
    'write',
    'Save a page for later',
    'Adds a page to the read-it-later list.',
    {
      file: FILE,
      url: URL_INPUT,
      title: LINE.optional(),
      tags: TAGS.optional(),
      summary: LINE.optional(),
    },
    async ({ file, url, title, tags, summary }) => {
      const id = crypto.randomUUID();
      const saved = await workspace.edit('read_later', file, 'save a page', (content) =>
        addReadLaterEntry(
          content,
          { url, title: title ?? new URL(url).hostname, tags, summary },
          id,
          clock.now.getTime(),
        ),
      );
      return { ...saved, id };
    },
  );

  tool(
    ctx,
    'read_later_mark',
    'write',
    'Mark a page read or unread',
    'Changes the state of a read-it-later item.',
    { file: FILE, id: ID, read: z.boolean().default(true) },
    async ({ file, id, read }) =>
      workspace.edit('read_later', file, `mark a page ${read ? 'read' : 'unread'}`, (content) => {
        const config = parseReadItLaterForWrite(content);
        indexOfId(
          config.items.map((i) => i.id),
          id,
        );
        return serializeReadItLater(
          read ? markAsRead(config, id, clock.now.getTime()) : markAsNew(config, id),
        );
      }),
  );

  tool(
    ctx,
    'prompt_save',
    'write',
    'Add or change a prompt',
    'A reusable prompt; {{name}} marks a parameter. Without id a new one is added (title and body needed). With id, only the given fields change.',
    {
      file: FILE,
      id: ID.optional(),
      title: LINE.optional(),
      tags: TAGS.optional().describe('Replaces all tags'),
      body: TEXT.optional(),
    },
    async ({ file, id, title, tags, body }) =>
      workspace.edit('prompts', file, 'save a prompt', (content) => {
        const sections = parsePrompts(content);
        const old = id ? sections[indexOfId(sectionIds(sections), id)] : undefined;
        return putSection(
          content,
          id,
          addPromptEntry('', {
            title: title ?? old?.title ?? required(title, 'title'),
            tags: tags ?? old?.tags,
            body: body ?? old?.body ?? required(body, 'body'),
          }),
        );
      }),
  );

  tool(
    ctx,
    'command_save',
    'write',
    'Add or change a shell command',
    'Saves a command to the library; it is not run. {{name}} marks a parameter. Without id a new one is added (title and command needed). With id, only the given fields change.',
    {
      file: FILE,
      id: ID.optional(),
      title: LINE.optional(),
      tags: TAGS.optional().describe('Replaces all tags'),
      command: TEXT.optional(),
      note: TEXT.optional(),
    },
    async ({ file, id, title, tags, command, note }) =>
      workspace.edit('commands', file, 'save a command', (content) => {
        const sections = parsePrompts(content);
        const section = id ? sections[indexOfId(sectionIds(sections), id)] : undefined;
        const old = section && parseCommands(serializePrompts([section]))[0];
        return asCommands(
          putSection(
            content,
            id,
            addCommandEntry('', {
              title: title ?? section?.title ?? required(title, 'title'),
              tags: tags ?? section?.tags,
              command: command ?? old?.command ?? required(command, 'command'),
              note: note ?? old?.note,
            }),
          ),
        );
      }),
  );

  tool(
    ctx,
    'world_clock_add',
    'write',
    'Add a world clock',
    'Adds a time zone to a world clock widget.',
    {
      file: FILE,
      time_zone: z.string().max(100).describe('IANA name, e.g. Asia/Tokyo'),
      cities: z.array(LINE).max(20).default([]),
    },
    async ({ file, time_zone, cities }) => {
      if (!time_zone.includes('/') && time_zone !== 'UTC') {
        throw new ToolError('Use an IANA name such as Asia/Tokyo.');
      }
      if (!isTimeZone(time_zone)) throw new ToolError(`“${time_zone}” is not a time zone.`);
      return workspace.edit('timezones', file, 'add a world clock', (content) => {
        const data = parseTimezones(content);
        if (data.timezones.some((t) => t.name === time_zone)) {
          throw new ToolError(`${time_zone} is already there.`);
        }
        const now = clock.now.getTime();
        const entry = {
          id: crypto.randomUUID(),
          name: time_zone,
          offset: offsetOf(time_zone, clock.now),
          cities: cities.length > 0 ? cities : [cityOf(time_zone)],
          createdAt: now,
          updatedAt: now,
        };
        return serializeTimezones({ ...data, timezones: [...data.timezones, entry] });
      });
    },
  );

  tool(
    ctx,
    'rss_add_feed',
    'write',
    'Add a feed',
    'Subscribes an RSS widget to a feed.',
    { file: FILE, url: URL_INPUT.describe('Address of the RSS or Atom feed itself') },
    async ({ file, url }) =>
      workspace.edit('rss', file, 'add a feed', (content) => {
        const config = parseRssConfig(content);
        if (config.feedOptions.some((f) => sameUrl(f.url, url))) {
          throw new ToolError('That feed is already added.');
        }
        return serializeRssConfig(addRssFeed(config, url, crypto.randomUUID()));
      }),
  );

  tool(
    ctx,
    'board_overview_update',
    'write',
    'Change the board overview',
    'Sets what a board overview widget counts.',
    {
      file: FILE,
      show_backlog: z.boolean().optional(),
      show_in_progress: z.boolean().optional(),
      show_done: z.boolean().optional(),
      show_rejected: z.boolean().optional(),
      show_overdue: z.boolean().optional(),
      overdue_days: z.number().int().min(1).max(3650).optional(),
      min_age_days: z.number().int().min(0).max(3650).optional(),
      scope: z.enum(['all', 'business', 'personal']).optional(),
    },
    async ({ file, ...input }) =>
      workspace.edit('board_overview', file, 'change the board overview', (content) => {
        const patch: Partial<BoardOverviewConfig> = patchOf({
          showBacklog: input.show_backlog,
          showInProgress: input.show_in_progress,
          showDone: input.show_done,
          showRejected: input.show_rejected,
          showOverdue: input.show_overdue,
          overdueDays: input.overdue_days,
          minAgeDays: input.min_age_days,
          scope: input.scope,
        });
        return serializeBoardOverviewConfig({ ...parseBoardOverviewConfig(content), ...patch });
      }),
  );

  tool(
    ctx,
    'palette_save_entry',
    'write',
    'Add or change a palette entry',
    'A search engine, AI assistant or link tool of the command palette. An entry with the same name is replaced.',
    {
      section: z.enum(PALETTE_SECTIONS),
      name: LINE,
      url: z.string().max(4000).describe('With {query} where the typed text goes'),
      prefix: z
        .string()
        .max(20)
        .optional()
        .describe('Only for tools, and needed there: typed after “>”'),
      description: LINE.optional().describe('Only for tools'),
    },
    async ({ section, name, url, prefix, description }) =>
      workspace.edit('palette_settings', undefined, 'save a palette entry', (content) => {
        const { settings } = readPaletteSettings(content);
        const list: SearchEngineSetting[] = settings[section];
        const at = list.findIndex((e) => e.name === name);
        const index = at < 0 ? list.length : at;
        // Parameters can only be edited in the console, so a replaced entry keeps its own.
        let entry: SearchEngineSetting = { name, url, params: list[at]?.params ?? [] };
        let problem: string | null;
        if (section === 'tools') {
          const old = list[at] as PaletteToolSetting | undefined;
          const text = description ?? old?.description;
          const entryTool: PaletteToolSetting = {
            ...entry,
            prefix: (prefix ?? old?.prefix ?? required(prefix, 'prefix')).toLowerCase(),
            ...(text && { description: text }),
          };
          const others = settings.tools.filter((_, i) => i !== at);
          problem = toolProblem(entryTool, others);
          entry = entryTool;
        } else {
          problem = searchEngineProblem(entry);
        }
        if (problem) throw new ToolError(problem);
        return serializePaletteSettings({
          ...settings,
          [section]: [...list.slice(0, index), entry, ...list.slice(index + 1)],
        });
      }),
  );
}

const sameUrl = (a: unknown, b: string): boolean => {
  try {
    return new URL(String(a)).href === new URL(b).href;
  } catch {
    return false;
  }
};

/** `America/New_York` → `New York`. */
const cityOf = (timeZone: string): string =>
  timeZone.slice(timeZone.lastIndexOf('/') + 1).replace(/_/g, ' ');
