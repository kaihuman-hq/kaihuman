import {
  addMilestone,
  addTodoEntry,
  type BoardSort,
  cyclePriority,
  type DueFilter,
  filterRecent,
  getUpcomingMilestone,
  type Milestone,
  matchesBoardSearch,
  matchesDueFilter,
  moveTodo,
  parseTodos,
  removeMilestone,
  type StreamMode,
  type StreamSort,
  serializeTodos,
  setMilestone,
  setStatus,
  setTodoColor,
  setTodoPriority,
  sortByDue,
  sortByNewest,
  sortStreams,
  streamItems,
  type TaskList,
  type TodoColor,
  type TodoData,
  type TodoDue,
  type TodoItem,
  type TodoRepeat,
  type TodoStatus,
  taskListName,
  updateMilestone,
  updateTodoText,
} from '@kaihuman/formats';
import { githubRepoFiles, type RepoFiles } from './quick-capture.js';
import { setDueOnData, setRepeatOnData } from './todo-due.js';
import { parseTodosCached } from './todo-parse-cache.js';

export const TODO_STATUSES = [
  'backlog',
  'in-progress',
  'done',
  'rejected',
] as const satisfies readonly TodoStatus[];

/** One card. `itemIndex` addresses the item inside its file; it is only valid until the next write. */
export interface BoardItem {
  item: TodoItem;
  itemIndex: number;
  filePath: string;
}

export type BoardColumns = Record<TodoStatus, BoardItem[]>;

export interface BoardFilter {
  search?: string;
  tag?: string;
  milestoneId?: string;
  /** Restrict to these files; empty or absent means all. */
  files?: readonly string[];
  /** Due-date state; absent means all. */
  due?: DueFilter;
  /** Only todos of the next milestone that is still due (the console's UPCOMING toggle). */
  upcoming?: boolean;
  /** Card order inside a column; defaults to newest first. */
  sort?: BoardSort;
  /** Columns limited to todos touched in the last two weeks (the console's "2W"). */
  recent?: Partial<Record<TodoStatus, boolean>>;
}

/** One stream: a todo file with the rows its mode and the search keep. */
export interface Stream {
  path: string;
  data: TodoData;
  rows: { item: TodoItem; index: number }[];
}

export type BoardResult = { ok: true } | { ok: false; error: string };

/** Header text naming the file(s) a board shows: the path itself, or a count plus short names. */
export const describeBoardFiles = (
  paths: readonly string[],
): { label: string; detail?: string } => {
  const [only] = paths;
  if (only !== undefined && paths.length === 1) return { label: only };
  return {
    label: `${paths.length} todo files`,
    detail: paths.map((p) => p.slice(p.lastIndexOf('/') + 1)).join(', '),
  };
};

/** `.todos.md` files to aggregate: all in the tree, plus the inbox even before it exists. */
export const todoFilePaths = (files: RepoFiles): string[] => {
  const inbox = `${files.appFolder()}/inbox.todos.md`;
  const paths = files.todoPaths();
  return paths.includes(inbox) ? paths : [inbox, ...paths];
};

export interface LoadedTodoFile {
  path: string;
  data: TodoData;
}

export const loadTodoFiles = async (files: RepoFiles): Promise<LoadedTodoFile[]> => {
  const paths = todoFilePaths(files);
  // Concurrent: a cold read is a network round trip per file, and `all` keeps the path order.
  const contents = await Promise.all(paths.map((path) => files.read(path)));
  const loaded: LoadedTodoFile[] = [];
  paths.forEach((path, i) => {
    const content = contents[i];
    if (content !== null && content !== undefined)
      loaded.push({ path, data: parseTodosCached(content) });
  });
  return loaded;
};

/** The todo files already in memory, parsed; empty when the port cannot peek or nothing is cached. */
export const peekTodoFiles = (files: RepoFiles): LoadedTodoFile[] => {
  const { peek } = files;
  const loaded: LoadedTodoFile[] = [];
  if (!peek) return loaded;
  for (const path of todoFilePaths(files)) {
    const content = peek(path);
    if (content !== null) loaded.push({ path, data: parseTodosCached(content) });
  }
  return loaded;
};

/** Same paths in the same order, each with the identical (cached) parse result. */
const sameFiles = (a: readonly LoadedTodoFile[], b: readonly LoadedTodoFile[]): boolean =>
  a.length === b.length && a.every((f, i) => f.path === b[i]?.path && f.data === b[i]?.data);

/** Milestones are repo-wide: the first definition of an id wins, ordered by due date. */
export const mergeMilestones = (loaded: readonly LoadedTodoFile[]): Milestone[] => {
  const seen = new Map<string, Milestone>();
  for (const { data } of loaded)
    for (const m of data.milestones) if (!seen.has(m.id)) seen.set(m.id, m);
  return [...seen.values()].sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
};

const sameKey = (a: readonly unknown[], b: readonly unknown[]) => a.every((v, i) => v === b[i]);

const fail = (err: unknown): BoardResult => ({
  ok: false,
  error: err instanceof Error ? err.message : String(err),
});

const slugify = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '-');

export class KanbanBoardController {
  private loaded: LoadedTodoFile[] = [];
  private filter: BoardFilter = {};
  /** Deep-link scope; kept apart from `filter` because the view replaces `filter` on every tag pick. */
  private pinned: { milestoneId?: string; itemId?: string } = {};

  constructor(private readonly files: RepoFiles = githubRepoFiles) {}

  private readonly listeners = new Set<() => void>();

  /** Bumped on every change to `loaded`; keys the `columns` and `streams` memo. */
  private version = 0;
  private columnsMemo?: { key: readonly unknown[]; value: BoardColumns };
  private streamsMemo?: { key: readonly unknown[]; value: Stream[] };

  /** 'same' lets a view skip the render: nothing it could show has changed. */
  async load(): Promise<'changed' | 'same'> {
    const next = await loadTodoFiles(this.files);
    if (sameFiles(this.loaded, next)) return 'same';
    this.loaded = next;
    this.version++;
    return 'changed';
  }

  /**
   * Fills the board from the copies already in memory, synchronously, so a remount paints the
   * cards at once while `load` revalidates. False when nothing is cached (show a spinner).
   */
  loadCached(): boolean {
    const loaded = peekTodoFiles(this.files);
    if (loaded.length === 0) return false;
    this.loaded = loaded;
    this.version++;
    return true;
  }

  setFilter(filter: BoardFilter): void {
    this.filter = filter;
  }

  /** Scopes the board to a milestone or a single item (`kaihuman://board?milestone=|item=`). */
  pin(pinned: { milestoneId?: string; itemId?: string }): void {
    this.pinned = pinned;
    this.version++;
  }

  get paths(): string[] {
    return this.loaded.map((f) => f.path);
  }

  get milestones(): Milestone[] {
    return mergeMilestones(this.loaded);
  }

  /** Loaded files as Tasks-board lists; `items` is the file's own array, so indexes address writes. */
  taskLists(): TaskList[] {
    const inbox = `${this.files.appFolder()}/inbox.todos.md`;
    return this.loaded.map(({ path, data }) => ({
      path,
      name: taskListName(path, inbox),
      ...(data.color && { color: data.color }),
      items: data.items,
    }));
  }

  get inboxPath(): string {
    return `${this.files.appFolder()}/inbox.todos.md`;
  }

  /** Every tag in use, for the filter chips. */
  get tags(): string[] {
    const tags = new Set<string>();
    for (const { data } of this.loaded)
      for (const item of data.items) for (const t of item.tags) tags.add(t);
    return [...tags].sort();
  }

  /** The milestone the "upcoming" filter scopes to, if any is still due. */
  get upcomingMilestone(): Milestone | undefined {
    return getUpcomingMilestone(this.milestones);
  }

  columns(now = Date.now()): BoardColumns {
    // Minute buckets: `now` only matters for day-level due and two-week recency cut-offs.
    const key = [this.version, this.filter, Math.floor(now / 60_000)];
    if (this.columnsMemo && sameKey(this.columnsMemo.key, key)) return this.columnsMemo.value;
    const value = this.computeColumns(now);
    this.columnsMemo = { key, value };
    return value;
  }

  private computeColumns(now: number): BoardColumns {
    const columns: BoardColumns = { backlog: [], 'in-progress': [], done: [], rejected: [] };
    const {
      search,
      tag,
      milestoneId,
      files,
      due = 'all',
      upcoming,
      sort = 'newest',
      recent = {},
    } = this.filter;
    const wantedTag = tag?.toLowerCase();
    const upcomingId = upcoming ? this.upcomingMilestone?.id : undefined;
    for (const { path, data } of this.loaded) {
      if (files?.length && !files.includes(path)) continue;
      data.items.forEach((item, itemIndex) => {
        // Widgets link with their own `<path>#<index>` id, which is unique across files.
        const pinnedItem = this.pinned.itemId;
        if (pinnedItem && item.id !== pinnedItem && `${path}#${itemIndex}` !== pinnedItem) return;
        if (this.pinned.milestoneId && item.milestoneId !== this.pinned.milestoneId) return;
        if (milestoneId && item.milestoneId !== milestoneId) return;
        if (upcomingId && item.milestoneId !== upcomingId) return;
        if (wantedTag && !item.tags.some((t) => t.toLowerCase() === wantedTag)) return;
        if (!matchesDueFilter(item, due, now)) return;
        if (!matchesBoardSearch(item, search ?? '')) return;
        columns[item.status].push({ item, itemIndex, filePath: path });
      });
    }
    for (const status of TODO_STATUSES) {
      const aged = filterRecent(columns[status], recent[status] ?? false, now);
      columns[status] = sort === 'due' ? sortByDue(aged) : sortByNewest(aged);
    }
    return columns;
  }

  /** Streams view: every todo file as a stream, busiest or newest first, high priority leading. */
  streams(mode: StreamMode, sort: StreamSort): Stream[] {
    const key = [this.version, this.filter, mode, sort];
    if (this.streamsMemo && sameKey(this.streamsMemo.key, key)) return this.streamsMemo.value;
    const value = this.computeStreams(mode, sort);
    this.streamsMemo = { key, value };
    return value;
  }

  private computeStreams(mode: StreamMode, sort: StreamSort): Stream[] {
    const { search: query = '', files } = this.filter;
    const loaded = files?.length ? this.loaded.filter((f) => files.includes(f.path)) : this.loaded;
    return sortStreams(loaded, sort, mode, query).map(({ path, data }) => ({
      path,
      data,
      rows: streamItems(data, mode, query),
    }));
  }

  /** Sets (or with `undefined`, clears) the file colour, persisted in the file's front matter. */
  setColor(path: string, color?: TodoColor): Promise<BoardResult> {
    return this.edit(path, (d) => setTodoColor(d, color));
  }

  /** Moves a todo within its file (`to` is a position in the file, as in the console). */
  moveItem(path: string, from: number, to: number): Promise<BoardResult> {
    return this.edit(path, (d) => {
      if (!d.items[from] || !d.items[to]) throw new Error('Todo not found');
      return moveTodo(d, from, to);
    });
  }

  /** Cycles none, high, super-high, ultra-high, none like the console's priority badge. */
  cyclePriority(path: string, index: number): Promise<BoardResult> {
    return this.edit(path, (d) => {
      const item = d.items[index];
      if (!item) throw new Error('Todo not found');
      return setTodoPriority(d, item.id, cyclePriority(item.priority));
    });
  }

  /**
   * Optimistic: adopts the change and notifies listeners at once, then saves; a failed save puts
   * the previous data back, so the board still ends up matching the repo.
   */
  private async commit(path: string, data: TodoData): Promise<void> {
    const entry = this.loaded.find((f) => f.path === path);
    const previous = entry?.data;
    if (entry) entry.data = data;
    else this.loaded.push({ path, data });
    this.changed();
    try {
      await this.files.write(path, serializeTodos(data));
    } catch (err) {
      const current = this.loaded.find((f) => f.path === path);
      if (current && current.data === data) {
        if (previous) current.data = previous;
        else this.loaded = this.loaded.filter((f) => f !== current);
        this.changed();
      }
      throw err;
    }
  }

  /** Called after every in-memory change (load, optimistic edit, rollback); returns unsubscribe. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  private data(path: string): TodoData | undefined {
    return this.loaded.find((f) => f.path === path)?.data;
  }

  private async edit(path: string, change: (data: TodoData) => TodoData): Promise<BoardResult> {
    const data = this.data(path);
    if (!data) return { ok: false, error: `${path} is not loaded` };
    try {
      await this.commit(path, change(data));
      return { ok: true };
    } catch (err) {
      return fail(err);
    }
  }

  setStatus(path: string, index: number, status: TodoStatus): Promise<BoardResult> {
    return this.edit(path, (d) => {
      if (!d.items[index]) throw new Error('Todo not found');
      return setStatus(d, index, status);
    });
  }

  remove(path: string, index: number): Promise<BoardResult> {
    return this.edit(path, (d) => {
      if (!d.items[index]) throw new Error('Todo not found');
      return { ...d, items: d.items.filter((_, i) => i !== index) };
    });
  }

  editText(path: string, index: number, text: string): Promise<BoardResult> {
    return this.edit(path, (d) => {
      if (!d.items[index]) throw new Error('Todo not found');
      if (!text.trim()) throw new Error('Nothing to add');
      return updateTodoText(d, index, text.trim());
    });
  }

  assignMilestone(
    path: string,
    index: number,
    milestoneId: string | undefined,
  ): Promise<BoardResult> {
    return this.edit(path, (d) => {
      if (!d.items[index]) throw new Error('Todo not found');
      return setMilestone(d, index, milestoneId);
    });
  }

  /**
   * Sets (or with `undefined`, clears) the due date, like the other per-card edits. `repeat`
   * replaces the rule in the same write (`null` clears it); left out, the rule is kept.
   */
  setDue(
    path: string,
    index: number,
    due: TodoDue | undefined,
    repeat?: TodoRepeat | null,
  ): Promise<BoardResult> {
    return this.edit(path, (d) => {
      const dated = setDueOnData(d, index, due);
      return due && repeat !== undefined
        ? setRepeatOnData(dated, index, repeat ?? undefined)
        : dated;
    });
  }

  addTodo(
    path: string,
    text: string,
    tags: string[] = [],
    milestoneId?: string,
  ): Promise<BoardResult> {
    // Goes through the shared entry writer so `#tag` in the text and tag de-duplication match the console.
    return this.edit(path, (d) =>
      parseTodos(addTodoEntry(serializeTodos(d), { text, tags, milestoneId })),
    );
  }

  /** Moves a todo to another file. The target is written first: a failure then duplicates rather than loses it. */
  async moveTodo(fromPath: string, index: number, toPath: string): Promise<BoardResult> {
    if (fromPath === toPath) return { ok: true };
    const source = this.data(fromPath);
    const item = source?.items[index];
    if (!source || !item) return { ok: false, error: 'Todo not found' };
    const target = this.data(toPath) ?? { milestones: [], items: [], isLegacyFormat: false };
    try {
      await this.commit(toPath, { ...target, items: [...target.items, item] });
      await this.commit(fromPath, { ...source, items: source.items.filter((_, i) => i !== index) });
      return { ok: true };
    } catch (err) {
      return fail(err);
    }
  }

  async addMilestone(name: string, dueDate?: string, path?: string): Promise<BoardResult> {
    const id = slugify(name);
    if (!id) return { ok: false, error: 'A milestone needs a name' };
    if (this.milestones.some((m) => m.id === id))
      return { ok: false, error: `Milestone ${id} already exists` };
    const target = path ?? this.loaded[0]?.path ?? `${this.files.appFolder()}/inbox.todos.md`;
    const data = this.data(target) ?? { milestones: [], items: [], isLegacyFormat: false };
    try {
      await this.commit(
        target,
        addMilestone(data, { id, name: name.trim(), ...(dueDate ? { dueDate } : {}) }),
      );
      return { ok: true };
    } catch (err) {
      return fail(err);
    }
  }

  async updateMilestone(id: string, update: Partial<Omit<Milestone, 'id'>>): Promise<BoardResult> {
    const owners = this.loaded.filter((f) => f.data.milestones.some((m) => m.id === id));
    if (owners.length === 0) return { ok: false, error: `Milestone ${id} not found` };
    try {
      for (const { path, data } of owners)
        await this.commit(path, updateMilestone(data, id, update));
      return { ok: true };
    } catch (err) {
      return fail(err);
    }
  }

  /** Deletes the milestone and unassigns its todos, in every file that defines or references it. */
  async removeMilestone(id: string): Promise<BoardResult> {
    const affected = this.loaded.filter(
      (f) =>
        f.data.milestones.some((m) => m.id === id) ||
        f.data.items.some((i) => i.milestoneId === id),
    );
    if (affected.length === 0) return { ok: false, error: `Milestone ${id} not found` };
    try {
      for (const { path, data } of affected) await this.commit(path, removeMilestone(data, id));
      return { ok: true };
    } catch (err) {
      return fail(err);
    }
  }
}
