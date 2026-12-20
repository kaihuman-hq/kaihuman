import { githubFileStore } from '@kaihuman/core';
import {
  addTodoEntry,
  completeTodo,
  dueStatus,
  inboxPathFor,
  parseTodos,
  QUICK_DUE_OPTIONS,
  rescheduleDate,
  serializeTodos,
  setStatus,
  setTodoDue,
  sortTaskRows,
  TASK_SMART_LABELS,
  type TaskBoardView,
  type TaskList,
  type TaskSmartView,
  type TaskSort,
  TODO_COLOR_HEX,
  TODO_COLORS,
  taskBoardCounts,
  taskDueLabel,
  taskListName,
  taskRows,
  updateTodoText,
  withDate,
} from '@kaihuman/formats';
import { Card, Chip, IconButton, PageHeader, Segmented, StatusBar } from '@kaihuman/ui';
import {
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Hash,
  Inbox,
  List,
  Menu,
  MoreHorizontal,
  Repeat,
  Sun,
} from 'lucide-preact';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { route } from 'preact-router';
import { DueNotifyToggle } from '../components/DueNotifier';
import { searchTaskRows } from './taskSearch';

const MENU_ITEM = 'block w-full px-3 py-1.5 text-left text-k-body hover:bg-[var(--k-paper2)]';

const URL_RE = /https?:\/\/[^\s]+/g;

const withLinks = (text: string) => {
  const parts: (string | JSX.Element)[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(
      <a
        key={m.index}
        href={m[0]}
        target="_blank"
        rel="noopener noreferrer"
        class="break-all text-[var(--k-acc-text)] underline"
      >
        {m[0]}
      </a>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
};

const EditText = ({
  value,
  onSave,
  onCancel,
}: {
  value: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) => {
  const ref = useRef<HTMLInputElement>(null);
  // Enter/Escape unmount the input, which can fire blur again; settle only once.
  const settled = useRef(false);
  useEffect(() => ref.current?.select(), []);
  const finish = (save: boolean) => {
    if (settled.current) return;
    settled.current = true;
    if (save) onSave(ref.current?.value ?? value);
    else onCancel();
  };
  return (
    <input
      ref={ref}
      type="text"
      // biome-ignore lint/a11y/noAutofocus: focus follows the user's explicit edit action
      autoFocus
      defaultValue={value}
      aria-label="Edit task text"
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') finish(false);
      }}
      onBlur={() => finish(true)}
      class="min-w-0 flex-1 rounded-lg bg-[var(--k-pane)] px-2 py-0.5 text-k-body"
    />
  );
};

// Tags carry no colour in the file format, so each tag gets a stable one from the todo palette.
const tagColor = (tag: string) => {
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TODO_COLOR_HEX[TODO_COLORS[h % TODO_COLORS.length] ?? 'sky'];
};

const sameView = (a: TaskBoardView, b: TaskBoardView) => JSON.stringify(a) === JSON.stringify(b);

const SMART_ICONS: Record<TaskSmartView, typeof Sun> = {
  today: Sun,
  week: CalendarDays,
  inbox: Inbox,
  completed: CheckSquare,
};

const DueMenu = ({
  label,
  now,
  onPick,
  children,
  triggerClass = 'flex size-8 items-center justify-center rounded-full text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]',
}: {
  label: string;
  now: number;
  onPick: (date: string | undefined) => void;
  children: ComponentChildren;
  triggerClass?: string;
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pick = (date: string | undefined) => {
    setOpen(false);
    onPick(date);
  };
  // Fixed positioning escapes the scroll containers that clipped the old right-anchored popover.
  // It opens rightwards from the trigger, then is clamped into the viewport (flipping above if
  // it would overflow the bottom).
  useLayoutEffect(() => {
    const el = menuRef.current;
    const t = triggerRef.current;
    if (!open || !el || !t) return;
    const tr = t.getBoundingClientRect();
    const { width, height } = el.getBoundingClientRect();
    const m = 8;
    const left = Math.max(m, Math.min(tr.left, window.innerWidth - m - width));
    const below = tr.bottom + 4;
    const top = below + height > window.innerHeight - m ? Math.max(m, tr.top - 4 - height) : below;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [open]);
  const itemClass = MENU_ITEM;
  return (
    <fieldset
      class="relative flex m-0 p-0 border-0 min-w-0"
      onFocusOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        ref={triggerRef}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        class={triggerClass}
      >
        {children}
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Reschedule"
          // Inline position: the menu is placed in viewport coordinates, outside any scroll parent.
          style={{ position: 'fixed' }}
          class="left-0 top-0 z-30 min-w-44 rounded-xl border border-[var(--k-edge)] bg-[var(--k-card)] py-1 text-k-body text-[var(--k-fg)] shadow-[var(--k-lift-2)]"
        >
          {QUICK_DUE_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="menuitem"
              class={itemClass}
              onClick={() => pick(rescheduleDate(o.id, now))}
            >
              {o.label}
            </button>
          ))}
          <button type="button" role="menuitem" class={itemClass} onClick={() => pick(undefined)}>
            No date
          </button>
          <label class="flex items-center gap-2 px-3 py-1.5">
            <span class="text-k-meta text-[var(--k-mut)]">Pick date</span>
            <input
              type="date"
              aria-label="Custom due date"
              class="min-w-0 flex-1 bg-transparent text-k-meta"
              onChange={(e) => {
                const v = (e.target as HTMLInputElement).value;
                if (v) pick(v);
              }}
            />
          </label>
        </div>
      )}
    </fieldset>
  );
};

const NavRow = ({
  active,
  onClick,
  icon,
  label,
  count,
  dot,
}: {
  active: boolean;
  onClick: () => void;
  icon: ComponentChildren;
  label: string;
  count?: number;
  dot?: string;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    class={`flex h-9 w-full items-center gap-2 rounded-full px-3 text-left text-k-ui ${
      active
        ? 'bg-[var(--k-pane)] text-[var(--k-fg)]'
        : 'text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]'
    }`}
  >
    <span class="shrink-0 flex">{icon}</span>
    <span class="flex-1 truncate">{label}</span>
    {dot && <span class="w-2 h-2 rounded-full shrink-0" style={{ background: dot }} />}
    {count ? <span class="text-k-meta tabular-nums text-[var(--k-mut)]">{count}</span> : null}
  </button>
);

const SectionLabel = ({ children }: { children: ComponentChildren }) => (
  <div class="px-3 pb-1 pt-4 text-k-meta text-[var(--k-mut)]">{children}</div>
);

export const TasksBoardPage = () => {
  const tree = githubFileStore.tree.value;
  const openFiles = githubFileStore.openFiles.value;
  const inboxPath = inboxPathFor(githubFileStore.appFolder.value);

  const [view, setView] = useState<TaskBoardView>({ kind: 'smart', id: 'today' });
  const [sort, setSort] = useState<TaskSort>('due');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftDue, setDraftDue] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<string>();

  useEffect(() => {
    if (githubFileStore.tree.peek().length === 0) githubFileStore.loadTree();
  }, []);

  const paths = useMemo(() => {
    const all = tree.filter((t) => t.path.endsWith('.todos.md')).map((t) => t.path);
    return [...all.filter((p) => p === inboxPath), ...all.filter((p) => p !== inboxPath).sort()];
  }, [tree, inboxPath]);

  useEffect(() => {
    for (const p of paths) githubFileStore.ensureFresh(p);
  }, [paths]);

  const lists = useMemo<TaskList[]>(
    () =>
      paths
        .filter((p) => openFiles[p]?.content !== undefined)
        .map((p) => {
          const data = parseTodos(openFiles[p]?.content ?? '');
          return {
            path: p,
            name: taskListName(p, inboxPath),
            color: data.color,
            items: data.items,
          };
        }),
    [paths, openFiles, inboxPath],
  );

  const now = Date.now();
  const counts = taskBoardCounts(lists, inboxPath, now);
  const searching = query.trim() !== '';
  const rows = sortTaskRows(
    searching ? searchTaskRows(lists, query) : taskRows(lists, view, inboxPath, now),
    sort,
  );

  const title =
    view.kind === 'smart'
      ? TASK_SMART_LABELS[view.id]
      : view.kind === 'tag'
        ? `#${view.tag}`
        : taskListName(view.path, inboxPath);
  const targetPath = view.kind === 'list' ? view.path : inboxPath;
  const targetName = taskListName(targetPath, inboxPath);

  const select = (next: TaskBoardView) => {
    setView(next);
    setSidebarOpen(false);
  };

  const write = async (path: string, content: string) => {
    if (openFiles[path]) {
      githubFileStore.updateFileContent(path, content);
      await githubFileStore.saveFile(path);
    } else {
      await githubFileStore.createFile(path, content);
    }
  };

  const toggle = (path: string, id: string, done: boolean) => {
    const data = parseTodos(openFiles[path]?.content ?? '');
    const index = data.items.findIndex((it) => it.id === id);
    if (index < 0) return;
    const next = done ? setStatus(data, index, 'backlog') : completeTodo(data, id);
    write(path, serializeTodos(next));
  };

  const reschedule = (path: string, id: string, date: string | undefined) => {
    const data = parseTodos(openFiles[path]?.content ?? '');
    const item = data.items.find((it) => it.id === id);
    if (!item) return;
    write(path, serializeTodos(setTodoDue(data, id, date ? withDate(item, date) : undefined)));
  };

  const saveText = (path: string, id: string, text: string) => {
    setEditing(undefined);
    const next = text.trim();
    const data = parseTodos(openFiles[path]?.content ?? '');
    const index = data.items.findIndex((it) => it.id === id);
    if (!next || index < 0 || data.items[index]?.text === next) return;
    write(path, serializeTodos(updateTodoText(data, index, next)));
  };

  const add = (e: Event) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const tags = view.kind === 'tag' ? [view.tag] : [];
    write(
      targetPath,
      addTodoEntry(openFiles[targetPath]?.content ?? '', {
        text,
        tags,
        position: 'top',
        ...(draftDue && { due: { date: draftDue } }),
      }),
    );
    setDraft('');
    setDraftDue('');
  };

  const loading = paths.some((p) => openFiles[p]?.content === undefined);

  const sidebar = (
    <nav class="flex h-full flex-col overflow-y-auto" aria-label="Task lists">
      {(['today', 'week', 'inbox'] as const).map((id) => {
        const Icon = SMART_ICONS[id];
        return (
          <NavRow
            key={id}
            active={sameView(view, { kind: 'smart', id })}
            onClick={() => select({ kind: 'smart', id })}
            icon={<Icon size={14} />}
            label={TASK_SMART_LABELS[id]}
            count={counts.smart[id]}
          />
        );
      })}
      <SectionLabel>Lists</SectionLabel>
      {lists
        .filter((l) => l.path !== inboxPath)
        .map((l) => (
          <NavRow
            key={l.path}
            active={sameView(view, { kind: 'list', path: l.path })}
            onClick={() => select({ kind: 'list', path: l.path })}
            icon={<List size={14} />}
            label={l.name}
            count={counts.lists[l.path]}
            dot={l.color && TODO_COLOR_HEX[l.color]}
          />
        ))}
      {counts.tags.length > 0 && <SectionLabel>Tags</SectionLabel>}
      {counts.tags.map(([tag, n]) => (
        <NavRow
          key={tag}
          active={sameView(view, { kind: 'tag', tag })}
          onClick={() => select({ kind: 'tag', tag })}
          icon={<Hash size={14} />}
          label={tag}
          count={n}
          dot={tagColor(tag)}
        />
      ))}
      <div class="mt-auto pt-4">
        <NavRow
          active={sameView(view, { kind: 'smart', id: 'completed' })}
          onClick={() => select({ kind: 'smart', id: 'completed' })}
          icon={<CheckSquare size={14} />}
          label={TASK_SMART_LABELS.completed}
        />
      </div>
    </nav>
  );

  return (
    <>
      <div class="flex h-full w-full max-w-[1280px] flex-col overflow-hidden px-4 pt-4 text-[var(--k-fg)] md:px-6 md:pt-6 min-[1280px]:px-10 min-[1280px]:pt-10">
        <PageHeader
          title={title}
          eyebrow="Tasks"
          actions={
            <>
              <IconButton label="Show lists" class="md:hidden" onClick={() => setSidebarOpen(true)}>
                <Menu size={18} />
              </IconButton>
              <input
                type="search"
                value={query}
                onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
                placeholder="Search all tasks"
                aria-label="Search all tasks"
                class="h-9 w-28 rounded-full bg-[var(--k-pane)] px-3.5 text-k-ui text-[var(--k-fg)] outline-none placeholder:text-[var(--k-mut)] focus-visible:outline-2 focus-visible:outline-[var(--k-acc)] md:w-48"
              />
              <DueNotifyToggle />
              <Segmented
                label="Sort tasks"
                value={sort}
                onChange={setSort}
                options={[
                  { value: 'due', label: 'Due' },
                  { value: 'list', label: 'List' },
                ]}
              />
              <div class="relative">
                <IconButton
                  label="More"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen(!menuOpen)}
                >
                  <MoreHorizontal size={18} />
                </IconButton>
                {menuOpen && (
                  <div class="absolute right-0 top-11 z-30 min-w-44 rounded-xl border border-[var(--k-edge)] bg-[var(--k-card)] py-1 text-k-body shadow-[var(--k-lift-2)]">
                    {view.kind === 'list' && (
                      <button
                        type="button"
                        class={MENU_ITEM}
                        onClick={() => route(`/files/${encodeURIComponent(view.path)}`)}
                      >
                        Open list file
                      </button>
                    )}
                    <button type="button" class={MENU_ITEM} onClick={() => route('/board')}>
                      Kanban board
                    </button>
                    <button type="button" class={MENU_ITEM} onClick={() => route('/stream')}>
                      Stream
                    </button>
                  </div>
                )}
              </div>
            </>
          }
        />
        <div class="relative flex min-h-0 flex-1 gap-6 pb-6">
          <aside class="hidden w-[200px] shrink-0 md:block">{sidebar}</aside>
          {sidebarOpen && (
            <div class="absolute inset-0 z-20 flex md:hidden">
              <aside class="w-[220px] rounded-[20px] border border-[var(--k-edge)] bg-[var(--k-card)] p-2">
                {sidebar}
              </aside>
              <button
                type="button"
                aria-label="Close lists"
                class="flex-1 bg-[var(--los-bg)]/70"
                onClick={() => setSidebarOpen(false)}
              />
            </div>
          )}
          <main class="min-w-0 flex-1 overflow-y-auto">
            {view.kind !== 'smart' || view.id !== 'completed' ? (
              <form onSubmit={add} class="mb-4 flex gap-2">
                <input
                  type="text"
                  value={draft}
                  onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
                  placeholder={`Add task to "${targetName}"`}
                  aria-label={`Add task to ${targetName}`}
                  class="h-10 min-w-0 flex-1 rounded-full bg-[var(--k-pane)] px-4 text-k-body text-[var(--k-fg)] outline-none placeholder:text-[var(--k-mut)] focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]"
                />
                <DueMenu
                  label="New task due date"
                  now={now}
                  onPick={(d) => setDraftDue(d ?? '')}
                  triggerClass="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--k-pane)] px-3.5 text-k-ui text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]"
                >
                  <CalendarClock size={16} />
                  {draftDue && <span>{draftDue}</span>}
                </DueMenu>
              </form>
            ) : null}
            {loading && rows.length === 0 && (
              <p class="py-6 text-center text-k-body text-[var(--k-mut)]">Loading…</p>
            )}
            {!loading && rows.length === 0 && (
              <p class="py-6 text-center text-k-body text-[var(--k-mut)]">No tasks</p>
            )}
            {rows.length > 0 && (
              <Card as="section" class="p-2">
                <ul class="flex flex-col">
                  {rows.map(({ item, list }) => {
                    const done = item.status === 'done';
                    const overdue = dueStatus(item, now) === 'overdue';
                    const due = taskDueLabel(item, now);
                    const rowKey = `${list.path}:${item.id}`;
                    return (
                      <li
                        key={rowKey}
                        // biome-ignore lint/a11y/noNoninteractiveTabindex: the row takes Enter/F2 to edit its text
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (
                            e.target === e.currentTarget &&
                            (e.key === 'Enter' || e.key === 'F2')
                          ) {
                            e.preventDefault();
                            setEditing(rowKey);
                          }
                        }}
                        class="flex min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-[var(--k-paper2)]"
                      >
                        <input
                          type="checkbox"
                          checked={done}
                          aria-label={done ? `Reopen ${item.text}` : `Complete ${item.text}`}
                          onChange={() => toggle(list.path, item.id, done)}
                          class="size-4 shrink-0 cursor-pointer accent-[var(--k-acc)]"
                        />
                        {editing === rowKey ? (
                          <EditText
                            value={item.text}
                            onSave={(text) => saveText(list.path, item.id, text)}
                            onCancel={() => setEditing(undefined)}
                          />
                        ) : (
                          // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: keyboard edit lives on the row (Enter/F2)
                          <span
                            data-row-title
                            class={`min-w-0 flex-1 cursor-text truncate text-k-row ${done ? 'text-[var(--k-mut)] line-through' : 'text-[var(--k-fg)]'}`}
                            onClick={(e) => {
                              if (!(e.target as HTMLElement).closest('a')) setEditing(rowKey);
                            }}
                          >
                            {withLinks(item.text)}
                          </span>
                        )}
                        <span class="flex shrink-0 items-center gap-2 text-k-meta text-[var(--k-mut)]">
                          <span class="max-w-24 truncate">{list.name}</span>
                          {item.repeat && <Repeat size={14} aria-label="Repeats" />}
                          {due &&
                            (overdue ? (
                              <span data-overdue>
                                <Chip kind="warn">{due}</Chip>
                              </span>
                            ) : (
                              <span class="tabular-nums">{due}</span>
                            ))}
                        </span>
                        {!done && (
                          <DueMenu
                            label={`Reschedule ${item.text}`}
                            now={now}
                            onPick={(date) => reschedule(list.path, item.id, date)}
                          >
                            <CalendarClock size={16} />
                          </DueMenu>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
          </main>
        </div>
      </div>
      <StatusBar
        mode="BOARD"
        onDashboardClick={() => route('/')}
        onFilesClick={() => route('/')}
        onBoardClick={() => route('/stream')}
      />
    </>
  );
};
