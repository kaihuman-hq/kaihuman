/** Finding, reading, creating and placing widgets, and deleting an entry of any of them. */
import {
  appFolderFor,
  dashboardConfigPath,
  parseDashboardConfig,
  resolveDashboards,
} from '@kaihuman/core/src/models/dashboard-config.js';
import {
  applyDashboardEdits,
  type DashboardEdit,
  newDashboardId,
} from '@kaihuman/core/src/models/dashboard-edit.js';
import {
  compareDue,
  PALETTE_SETTINGS_PATH,
  parseTodos,
  parseVacation,
  serializeVacation,
  type TodoItem,
} from '@kaihuman/formats';
import { z } from 'zod';
import { DELETABLE, deleteEntry, readEntries, todoIds, todoView } from '../entries.js';
import { ToolError } from '../errors.js';
import { KIND_NAMES, KINDS, type Kind, kindOf, kindSpec, slugify, widgetName } from '../kinds.js';
import type { Workspace } from '../workspace.js';
import { ID, LINE, type ToolContext, tool } from './toolkit.js';

/** Todo files `find_todos` reads in one call; each is a request to GitHub. */
const MAX_TODO_FILES = 40;
const PARALLEL_READS = 8;

const DASHBOARD = z
  .string()
  .max(200)
  .optional()
  .describe('Dashboard name from list_widgets. Left out: the first dashboard.');

async function dashboards(workspace: Workspace) {
  const paths = await workspace.paths();
  const path = dashboardConfigPath(paths);
  const text = paths.includes(path) ? ((await workspace.files.read(path))?.content ?? null) : null;
  return resolveDashboards(parseDashboardConfig(text), paths);
}

const findDashboard = (text: string | null, name: string | undefined): string => {
  const all = parseDashboardConfig(text).dashboards;
  const wanted = name?.trim().toLowerCase();
  const match = wanted ? all.find((d) => d.name.toLowerCase() === wanted || d.id === name) : all[0];
  if (!match) {
    throw new ToolError(
      `There is no dashboard “${name}”. There is: ${all.map((d) => d.name).join(', ')}`,
    );
  }
  return match.id;
};

/** One commit to the dashboard config; `edit` gets its current text. */
async function editDashboards(
  workspace: Workspace,
  what: string,
  edit: (text: string | null) => DashboardEdit,
) {
  const file = dashboardConfigPath(await workspace.paths());
  const { commit } = await workspace.files.update(file, `kaihuman: ${what}`, (text) => {
    const result = applyDashboardEdits(text, [edit(text)]);
    if (!result.ok) throw new ToolError(result.error);
    return result.text;
  });
  return { file, commit };
}

async function existingWidget(workspace: Workspace, file: string): Promise<string> {
  const paths = await workspace.paths();
  const exact = paths.find((p) => p === file && kindOf(p));
  if (exact) return exact;
  const matches = paths.filter((p) => {
    const kind = kindOf(p);
    return kind && widgetName(p, kind).toLowerCase() === file.trim().toLowerCase();
  });
  if (matches.length === 1) return matches[0] as string;
  throw new ToolError(
    matches.length > 1
      ? `Several widgets are called “${file}”: ${matches.join(', ')}`
      : `There is no widget “${file}”. See list_widgets.`,
  );
}

export function registerGeneralTools(ctx: ToolContext): void {
  const { workspace } = ctx;

  tool(
    ctx,
    'list_widgets',
    'read',
    'List widgets',
    'Every kaihuman widget file with its kind and name, the dashboards, and today’s date in the user’s time zone. Start here.',
    { kind: z.enum(KIND_NAMES).optional() },
    async ({ kind }) => {
      const { files, truncated } = await workspace.tree();
      const widgets = files.flatMap(({ path }) => {
        const k = kindOf(path);
        return k && (!kind || k === kind)
          ? [{ file: path, kind: k, name: widgetName(path, k) }]
          : [];
      });
      const encrypted = files.filter(
        ({ path }) => path.endsWith('.enc') && kindOf(path.slice(0, -4)),
      );
      return {
        repository: workspace.files.repo,
        today: workspace.clock.today,
        localTime: workspace.clock.wall.toISOString().slice(11, 16),
        timeZone: workspace.clock.timeZone,
        widgets,
        dashboards: (await dashboards(workspace)).map(({ name, paths }) => ({
          name,
          widgets: paths,
        })),
        ...(encrypted.length > 0 && {
          encrypted: encrypted.map((f) => f.path),
          note: 'Encrypted widgets can only be opened in the kaihuman app.',
        }),
        ...(truncated && { warning: 'The repository is very large; some files are not listed.' }),
      };
    },
  );

  tool(
    ctx,
    'read_widget',
    'read',
    'Read a widget',
    'A widget’s entries with their ids, plus its summary (streaks, totals, settings). Finished todos, read items and past events are left out unless include_done is set.',
    {
      file: z.string().min(1).max(500).describe('Path or name from list_widgets'),
      query: z.string().max(200).optional().describe('Only entries containing this text'),
      include_done: z.boolean().default(false),
      limit: z.number().int().min(1).max(500).default(50),
    },
    async ({ file, query, include_done, limit }) => {
      const path = await existingWidget(workspace, file);
      const kind = kindOf(path) as Kind;
      const content = await workspace.read(path, kind);
      const options = { query, includeDone: include_done, limit };
      try {
        return { file: path, kind, ...readEntries(kind, content, workspace.clock, options) };
      } catch (e) {
        throw e instanceof ToolError ? e : new ToolError(`${path} could not be read.`);
      }
    },
  );

  tool(
    ctx,
    'find_todos',
    'read',
    'Find todos',
    'Open todos across all todo lists, due soonest first. Use it to answer “what is due” and to find the file and id of a todo the user mentions.',
    {
      query: z.string().max(200).optional().describe('Words in the text or tags'),
      tag: z.string().max(100).optional(),
      due: z
        .enum(['overdue', 'today', 'week', 'any'])
        .optional()
        .describe(
          'today includes overdue; week is the next 7 days and overdue; any has a due date',
        ),
      status: z.enum(['open', 'backlog', 'in-progress', 'done', 'rejected']).default('open'),
      limit: z.number().int().min(1).max(200).default(50),
    },
    async ({ query, tag, due, status, limit }) => {
      const { clock } = workspace;
      const files = (await workspace.tree()).files.filter((f) => kindOf(f.path) === 'todos');
      const read = files.slice(0, MAX_TODO_FILES);
      const week = new Date(clock.wall.getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
      const needle = query?.trim().toLowerCase();
      const wantedTag = tag?.replace(/^#/, '').toLowerCase();
      const found: { item: TodoItem; row: Record<string, unknown> }[] = [];
      for (let i = 0; i < read.length; i += PARALLEL_READS) {
        const batch = read.slice(i, i + PARALLEL_READS);
        const texts = await Promise.all(batch.map((f) => workspace.files.blob(f.sha)));
        for (const [n, { path }] of batch.entries()) {
          const data = parseTodos(texts[n] as string);
          const ids = todoIds(data.items);
          data.items.forEach((item, index) => {
            const open = item.status === 'backlog' || item.status === 'in-progress';
            if (status === 'open' ? !open : item.status !== status) return;
            const tags = item.tags.map((t) => t.toLowerCase());
            if (wantedTag && !tags.includes(wantedTag)) return;
            if (needle && !`${item.text} ${tags.join(' ')}`.toLowerCase().includes(needle)) return;
            if (due) {
              if (!item.dueDate) return;
              if (due === 'overdue' && item.dueDate >= clock.today) return;
              if (due === 'today' && item.dueDate > clock.today) return;
              if (due === 'week' && item.dueDate > week) return;
            }
            found.push({
              item,
              row: { file: path, ...todoView(data, item, ids[index] as string, clock) },
            });
          });
        }
      }
      found.sort((a, b) => compareDue(a.item, b.item));
      return {
        today: clock.today,
        total: found.length,
        todos: found.slice(0, limit).map((f) => f.row),
        ...(files.length > read.length && {
          notSearched: files.slice(MAX_TODO_FILES).map((f) => f.path),
        }),
      };
    },
  );

  tool(
    ctx,
    'create_widget',
    'write',
    'Create a widget',
    'Makes a new, empty widget file and puts it on a dashboard. Fails if the file exists.',
    {
      kind: z.enum(KIND_NAMES),
      name: LINE.describe('Becomes the file name, e.g. “garden” or “2027”'),
      folder: z.string().max(300).optional().describe('Repository folder. Left out: .kh'),
      dashboard: DASHBOARD,
      place_on_dashboard: z.boolean().default(true),
    },
    async ({ kind, name, folder, dashboard, place_on_dashboard }) => {
      const paths = await workspace.paths();
      const segments = (folder ?? appFolderFor(paths)).split('/').filter((s) => s.trim());
      // A dot folder other than the app's holds tooling (`.git`, `.github`), never widgets.
      const bad = segments.some((s, i) =>
        s.startsWith('.') ? i > 0 || !/^\.(kh|lifeos)$/.test(s) : /[\\:*?"<>|]/.test(s),
      );
      if (bad) throw new ToolError('Use a folder inside the repository, such as “home/garden”.');
      const slug = slugify(name);
      if (!slug) throw new ToolError('Give the widget a name with letters or digits.');
      const path =
        kind === 'palette_settings'
          ? PALETTE_SETTINGS_PATH
          : [...segments, `${slug}${KINDS[kind].suffix}`].join('/');
      const starter =
        kind === 'vacation'
          ? serializeVacation({ ...parseVacation(''), title: name })
          : kindSpec(kind).starter;
      const { commit } = await workspace.files.update(path, `kaihuman: create ${path}`, (text) => {
        if (text !== null) throw new ToolError(`${path} already exists.`);
        return starter;
      });
      if (!place_on_dashboard) return { file: path, kind, commit };
      try {
        await editDashboards(workspace, `add ${slug || kind} to the dashboard`, (text) => ({
          type: 'addTile',
          dashboard: findDashboard(text, dashboard),
          path,
        }));
      } catch (e) {
        // The file exists by now, so a plain error would send the agent to create it again.
        const reason = e instanceof ToolError ? e.message : 'GitHub did not accept the change.';
        return { file: path, kind, commit, warning: `Created, but not on a dashboard: ${reason}` };
      }
      return { file: path, kind, commit, onDashboard: true };
    },
  );

  tool(
    ctx,
    'dashboard_place_widget',
    'write',
    'Put a widget on a dashboard',
    'Shows an existing widget on a dashboard. With create_dashboard, makes the dashboard first.',
    {
      file: z.string().min(1).max(500).describe('Path or name from list_widgets'),
      dashboard: DASHBOARD,
      create_dashboard: z.boolean().default(false),
    },
    async ({ file, dashboard, create_dashboard }) => {
      const path = await existingWidget(workspace, file);
      if (create_dashboard) {
        if (!dashboard?.trim()) throw new ToolError('Name the new dashboard.');
        await editDashboards(workspace, 'add a dashboard', (text) => {
          const taken = parseDashboardConfig(text).dashboards;
          if (taken.some((d) => d.name.toLowerCase() === dashboard.trim().toLowerCase())) {
            throw new ToolError(`There already is a dashboard “${dashboard}”.`);
          }
          const id = newDashboardId(text, workspace.clock.now.getTime());
          return { type: 'addDashboard', id, name: dashboard };
        });
      }
      return editDashboards(workspace, 'add a widget to the dashboard', (text) => ({
        type: 'addTile',
        dashboard: findDashboard(text, dashboard),
        path,
      }));
    },
  );

  tool(
    ctx,
    'dashboard_remove_widget',
    'write',
    'Take a widget off a dashboard',
    'Only the tile goes; the file and its data stay.',
    { file: z.string().min(1).max(500), dashboard: DASHBOARD },
    async ({ file, dashboard }) => {
      const path = await existingWidget(workspace, file);
      return editDashboards(workspace, 'remove a widget from the dashboard', (text) => ({
        type: 'removeTile',
        dashboard: findDashboard(text, dashboard),
        path,
      }));
    },
  );

  tool(
    ctx,
    'delete_entry',
    'delete',
    'Delete an entry',
    'Removes one entry from a widget for good: a todo, milestone, log line, event, destination, trip, trip step, transaction, bookmark, read-later item, portfolio value, collection row, prompt, command, world clock or feed. For a meter pass its key, for a meter reading its date, for a palette entry “tools/npm”. To finish a todo use todo_update instead.',
    { file: z.string().min(1).max(500).describe('Path or name from list_widgets'), id: ID },
    async ({ file, id }) => {
      const path = await existingWidget(workspace, file);
      const kind = kindOf(path) as Kind;
      if (!(DELETABLE as readonly Kind[]).includes(kind)) {
        throw new ToolError(
          'This widget has no entries to delete: use habit_check_in with done=false, or time_set_day.',
        );
      }
      return workspace.edit(kind, path, 'delete an entry', (content) =>
        deleteEntry(kind, content, id, workspace.clock),
      );
    },
  );
}
