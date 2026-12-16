import { githubFileStore, layoutStore } from '@kaihuman/core';
import {
  addMilestone,
  addTodoEntry,
  cyclePriority,
  filterRecent,
  getUpcomingMilestone,
  type Milestone,
  matchesBoardSearch,
  moveTodo,
  parseTodos,
  removeMilestone,
  STATUS_LABELS,
  serializeTodos,
  setMilestone,
  setStatus,
  setTodoColor,
  setTodoDue,
  setTodoPriority,
  setTodoRepeat,
  type TodoColor,
  type TodoData,
  type TodoDue,
  type TodoItem,
  type TodoRepeat,
  type TodoStatus,
  updateTodoText,
} from '@kaihuman/formats';
import type { Scope } from '@kaihuman/formats/business';
import {
  BarChart2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Circle,
  FileText,
  FolderInput,
  Palette,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Tags,
  Trash2,
  X,
  XCircle,
} from 'lucide-preact';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cn } from '../../utils';
import { Button as AtomButton, IconButton } from '../Atoms/Button';
import { Card } from '../Atoms/Card';
import { Chip, hueOf } from '../Atoms/Chip';
import { Textarea } from '../Atoms/Field';
import { PageHeader } from '../Atoms/PageHeader';
import { Segmented } from '../Atoms/Segmented';
import { MonoHeader, MonoLabel, MonoText } from '../Atoms/Typography';
import { RepeatFields, RepeatIcon } from '../Organisms/Widgets/RepeatFields';
import {
  fileLabel,
  formatFilePath,
  pruneFocus,
  usePersistedScope,
  withBusinessFiles,
} from '../scope-files';
import {
  type BoardSort,
  DUE_FILTER_LABELS,
  type DueFilter,
  dueBadge,
  matchesDueFilter,
  sortByDue,
} from './dueView';
import { moveTodoChanges } from './moveTodo';
import { buildRepeat, NO_REPEAT, type RepeatState, stateOf } from './repeatView';
import { type StreamMode, type StreamSort, StreamsBoard } from './StreamsBoard';
import { FileColorPicker, fileColorHex, PriorityBadge } from './TodoMarks';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AggregatedItem {
  item: TodoItem;
  itemIndex: number;
  filePath: string;
}

// Status colour is the icon only: warn for in progress, accent text for done, neutral otherwise.
const COLUMNS: { status: TodoStatus; label: string; icon: typeof Circle; colorClass: string }[] = [
  { status: 'backlog', label: 'Backlog', icon: Circle, colorClass: 'text-[var(--k-mut)]' },
  {
    status: 'in-progress',
    label: 'In progress',
    icon: PlayCircle,
    colorClass: 'text-[var(--k-warn)]',
  },
  { status: 'done', label: 'Done', icon: CheckCircle2, colorClass: 'text-[var(--k-acc-text)]' },
  { status: 'rejected', label: 'Rejected', icon: XCircle, colorClass: 'text-[var(--k-mut)]' },
];

/** "In Progress" to "In progress"; the shared labels are title case for the mobile app. */
const sentence = (label: string): string => label.charAt(0) + label.slice(1).toLowerCase();

const NEXT_STATUS: Record<TodoStatus, TodoStatus> = {
  backlog: 'in-progress',
  'in-progress': 'done',
  done: 'backlog',
  rejected: 'backlog',
};

/** Dot colour for list `i` in colour mode: evenly spaced hues in the theme's dot saturation. */
const listDot = (i: number): string => `hsl(${(i * 47) % 360} var(--k-dot-s) var(--k-dot-l))`;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function filterByAge(items: AggregatedItem[], recentOnly: boolean): AggregatedItem[] {
  return filterRecent(items, recentOnly);
}

// ─── Age buckets ──────────────────────────────────────────────────────────────

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const AGE_BUCKETS = [
  { key: 'new' as const, label: null }, // < 1 day  — no divider
  { key: 'day' as const, label: '> 1 day' }, // 1–3 days
  { key: 'days' as const, label: '> 3 days' }, // 3–7 days
  { key: 'week' as const, label: '> 1 week' }, // ≥ 7 days / undated
];

function getAgeBucket(createdAt: string | undefined): (typeof AGE_BUCKETS)[number]['key'] {
  if (!createdAt) return 'week';
  const age = Date.now() - new Date(createdAt).getTime();
  if (age < ONE_DAY_MS) return 'new';
  if (age < 3 * ONE_DAY_MS) return 'day';
  if (age < 7 * ONE_DAY_MS) return 'days';
  return 'week';
}

// ─── FileSelect ───────────────────────────────────────────────────────────────

const FileSelect = ({
  value,
  options,
  onChange,
  allowEmpty = true,
  triggerClassName,
  dropdownClassName,
}: {
  value: string;
  options: string[];
  onChange: (val: string) => void;
  allowEmpty?: boolean;
  triggerClassName?: string;
  dropdownClassName?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    const q = search.toLowerCase();
    return options.filter((fp) => fp.toLowerCase().includes(q));
  }, [options, search]);

  const display = value ? formatFilePath(value) : null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setSearch('');
          setOpen((v) => !v);
        }}
        className={cn(
          'flex items-center gap-1.5 rounded-full bg-[var(--k-pane)] outline-none transition-colors hover:bg-[var(--k-paper2)] focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]',
          triggerClassName ?? 'h-9 max-w-[220px] px-3 text-k-ui text-[var(--k-fg2)]',
        )}
      >
        <span className="flex-1 truncate text-left">
          {display ? (
            <>
              <span className="opacity-60">{display.dir}</span>
              <span className="font-bold text-[var(--los-fg)]">{display.name}</span>
            </>
          ) : (
            <span>All files</span>
          )}
        </span>
        <ChevronDown size={14} className="shrink-0" />
      </button>

      {open && (
        <div
          className={cn(
            'absolute top-full left-0 z-50 mt-1 flex flex-col overflow-hidden rounded-xl border border-[var(--k-edge)] bg-[var(--k-card)] shadow-[var(--k-lift-2)]',
            dropdownClassName ?? 'min-w-[180px] max-w-[320px] max-h-60',
          )}
        >
          <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--k-edge)] px-3 py-2">
            <Search size={10} className="text-[var(--los-muted)] shrink-0" />
            <input
              // biome-ignore lint/a11y/noAutofocus: intentional focus on dropdown open
              autoFocus
              type="text"
              value={search}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Search lists…"
              className="flex-1 bg-transparent text-k-chip font-mono outline-none text-[var(--los-fg)] placeholder:text-[var(--los-muted)] min-w-0"
            />
          </div>
          <div className="overflow-y-auto flex-1">
            {allowEmpty && !search && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className={cn(
                  'w-full text-left px-3 py-2 text-k-chip font-mono hover:bg-white/5 transition-colors',
                  value === '' ? 'text-[var(--los-accent)]' : 'text-[var(--los-muted)]',
                )}
              >
                All files
              </button>
            )}
            {filteredOptions.map((fp) => {
              const { dir, name } = formatFilePath(fp);
              return (
                <button
                  key={fp}
                  type="button"
                  onClick={() => {
                    onChange(fp);
                    setOpen(false);
                  }}
                  className={cn(
                    'w-full text-left px-3 py-2 text-k-chip font-mono hover:bg-white/5 transition-colors leading-snug',
                    value === fp ? 'bg-[var(--los-accent)]/10' : '',
                  )}
                >
                  {dir && (
                    <span className="block text-[var(--los-muted)] opacity-70 text-k-chip">
                      {dir}
                    </span>
                  )}
                  <span
                    className={cn(
                      'font-bold',
                      value === fp ? 'text-[var(--los-accent)]' : 'text-[var(--los-fg)]',
                    )}
                  >
                    {name}
                  </span>
                </button>
              );
            })}
            {filteredOptions.length === 0 && (
              <div className="px-3 py-2 text-k-chip font-mono text-[var(--los-muted)]">
                No results
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ─── AddTaskModal ─────────────────────────────────────────────────────────────

function dirOf(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(0, idx + 1) : '';
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function toFileName(name: string): string {
  const trimmed = name.trim();
  return trimmed.endsWith('.md') ? trimmed : `${trimmed}.md`;
}

const AddTaskModal = ({
  todoFilePaths,
  parsedFiles,
  initialFilePath,
  onClose,
  onAdd,
  onCreateFile,
  onOpenFile,
}: {
  todoFilePaths: string[];
  parsedFiles: { path: string; data: TodoData }[];
  initialFilePath: string;
  onClose: () => void;
  onAdd: (
    filePath: string,
    text: string,
    tags: string[],
    promptRefFile?: string,
  ) => Promise<void> | void;
  onCreateFile?: (path: string, content: string) => Promise<void>;
  onOpenFile?: (path: string) => void;
}) => {
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState(initialFilePath || todoFilePaths[0] || '');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [createPromptFile, setCreatePromptFile] = useState(false);
  const [promptFileName, setPromptFileName] = useState('');
  const [openAfter, setOpenAfter] = useState(false);
  const [createAnother, setCreateAnother] = useState(false);
  const textInputRef = useRef<HTMLInputElement>(null);

  const fileData = useMemo(
    () => parsedFiles.find((f) => f.path === selectedFile)?.data ?? null,
    [parsedFiles, selectedFile],
  );

  const availableTags = useMemo(() => {
    if (!fileData) return [];
    const tags = new Set<string>();
    for (const item of fileData.items) {
      for (const t of item.tags) tags.add(t);
    }
    return Array.from(tags).sort();
  }, [fileData]);

  const addNewTag = () => {
    const t = newTag.trim().toLowerCase().replace(/\s+/g, '-');
    if (!t || selectedTags.includes(t)) return;
    setSelectedTags((prev) => [...prev, t]);
    setNewTag('');
  };

  const handleAdd = async () => {
    if (!text.trim() || !selectedFile) return;
    let promptRefFile: string | undefined;
    if (createPromptFile && promptFileName.trim() && onCreateFile) {
      const fileName = toFileName(promptFileName);
      promptRefFile = `${dirOf(selectedFile)}${fileName}`;
    }
    // Await the task save before creating the prompt file to avoid concurrent
    // GitHub API pushes that cause 409 Conflict errors.
    await onAdd(selectedFile, text.trim(), selectedTags, promptRefFile);
    if (promptRefFile && onCreateFile) {
      await onCreateFile(promptRefFile, '');
      if (openAfter && onOpenFile) onOpenFile(promptRefFile);
    }
    if (createAnother) {
      setText('');
      setSelectedTags([]);
      setNewTag('');
      setCreatePromptFile(false);
      setPromptFileName('');
      textInputRef.current?.focus();
    } else {
      onClose();
    }
  };

  // Keep a ref to handleAdd to avoid stale closure in the keyboard listener
  const handleAddRef = useRef(handleAdd);
  useEffect(() => {
    handleAddRef.current = handleAdd;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        handleAddRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const showFileDropdown = !initialFilePath && todoFilePaths.length > 1;
  const basePath = dirOf(selectedFile);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop dismiss pattern
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop dismiss pattern
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" onClick={onClose}>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: stop propagation */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: stop propagation */}
      <div
        className="relative w-full max-w-lg p-6 rounded-[20px] border border-[var(--k-edge)] bg-[var(--k-card)] shadow-[var(--k-lift-2)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <MonoHeader>Add task</MonoHeader>
          <button
            type="button"
            onClick={onClose}
            className="hover:text-[var(--los-accent)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {showFileDropdown && (
          <div className="mb-4">
            <MonoLabel className="mb-1 block">File</MonoLabel>
            <FileSelect
              value={selectedFile}
              options={todoFilePaths}
              onChange={(fp) => {
                setSelectedFile(fp);
                setSelectedTags([]);
              }}
              allowEmpty={false}
              triggerClassName="w-full text-sm px-3 py-2 text-[var(--los-fg)] justify-between"
              dropdownClassName="w-full max-h-60"
            />
          </div>
        )}

        <input
          ref={textInputRef}
          // biome-ignore lint/a11y/noAutofocus: intentional modal focus
          autoFocus
          type="text"
          value={text}
          onInput={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) handleAdd();
          }}
          placeholder="Task description"
          className="w-full bg-transparent border border-[var(--los-border)] focus:border-[var(--los-accent)] px-3 py-2 text-sm font-mono outline-none transition-colors mb-4"
        />

        <div className="mb-4">
          <MonoLabel className="mb-2 block">Tags</MonoLabel>
          {availableTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {availableTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setSelectedTags((prev) =>
                      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
                    )
                  }
                  className={cn(
                    'text-k-chip font-mono px-2 py-0.5 border transition-colors',
                    selectedTags.includes(tag)
                      ? 'border-[var(--los-accent)] text-[var(--los-accent)] bg-[var(--los-accent)]/10'
                      : 'border-[var(--los-border)] text-[var(--los-muted)] hover:border-[var(--los-fg)]',
                  )}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={newTag}
              onInput={(e) => setNewTag(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addNewTag();
                }
              }}
              className="flex-1 bg-transparent border border-[var(--los-border)] focus:border-[var(--los-accent)] px-3 py-1.5 text-sm font-mono outline-none transition-colors"
              placeholder="new-tag"
            />
            <button
              type="button"
              onClick={addNewTag}
              disabled={!newTag.trim()}
              className="px-3 border border-[var(--los-border)] text-xs font-mono hover:bg-white/5 disabled:opacity-40 transition-colors"
            >
              Add
            </button>
          </div>
          {selectedTags.length > 0 && (
            <MonoText className="text-k-chip text-[var(--los-muted)] mt-1">
              Selected: {selectedTags.map((t) => `#${t}`).join(' ')}
            </MonoText>
          )}
        </div>

        {/* Prompt file */}
        <div className="flex flex-col gap-4 border-t border-[var(--los-border)] pt-5">
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={createPromptFile}
              onChange={(e) => {
                const v = e.currentTarget.checked;
                if (v && !promptFileName) setPromptFileName(slugify(text) || 'prompt');
                setCreatePromptFile(v);
              }}
              className="accent-[var(--los-accent)] w-4 h-4 shrink-0"
            />
            <MonoLabel className="cursor-pointer">Create prompt file</MonoLabel>
          </label>

          {createPromptFile && (
            <div className="flex flex-col gap-4 pl-4 border-l-2 border-[var(--los-accent)]/30">
              <div className="flex flex-col gap-2">
                <MonoLabel>File name</MonoLabel>
                <div className="flex items-center gap-2">
                  {basePath && (
                    <span className="text-k-chip font-mono text-[var(--los-muted)] shrink-0">
                      {basePath}
                    </span>
                  )}
                  <input
                    type="text"
                    value={promptFileName}
                    onInput={(e) => setPromptFileName(e.currentTarget.value)}
                    placeholder="prompt.md"
                    className="flex-1 bg-transparent border border-[var(--los-border)] focus:border-[var(--los-accent)] px-2 py-1 text-xs font-mono outline-none transition-colors"
                  />
                </div>
                <span className="text-k-chip font-mono text-[var(--los-muted)]">
                  {basePath}
                  {toFileName(promptFileName || 'prompt')}
                </span>
              </div>

              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={openAfter}
                  onChange={(e) => setOpenAfter(e.currentTarget.checked)}
                  className="accent-[var(--los-accent)] w-4 h-4 shrink-0"
                />
                <MonoLabel className="cursor-pointer text-k-chip">
                  Open in focus mode afterwards
                </MonoLabel>
              </label>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-3">
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={createAnother}
              onChange={(e) => setCreateAnother(e.currentTarget.checked)}
              className="accent-[var(--los-accent)] w-4 h-4 shrink-0"
            />
            <MonoLabel className="cursor-pointer text-k-chip">
              Create another after saving
            </MonoLabel>
          </label>
          <button
            type="button"
            onClick={handleAdd}
            disabled={!text.trim() || !selectedFile}
            className="w-full py-2 bg-[var(--los-accent)] text-black text-xs font-mono font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
          >
            Add task
            <span className="opacity-50 font-normal text-k-chip">ctrl+↵</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── MilestoneManager ────────────────────────────────────────────────────────

const MilestoneManager = ({
  milestones,
  allFilePaths,
  onClose,
}: {
  milestones: Milestone[];
  allFilePaths: string[];
  onClose: () => void;
}) => {
  const [name, setName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [targetFile, setTargetFile] = useState(allFilePaths[0] ?? '');

  const handleAdd = () => {
    const id = name.trim().toLowerCase().replace(/\s+/g, '-');
    if (!id || !targetFile) return;
    const openFiles = githubFileStore.openFiles.peek();
    const file = openFiles[targetFile];
    if (!file) return;
    const data = parseTodos(file.content);
    const newData = addMilestone(data, { id, name: name.trim(), dueDate: dueDate || undefined });
    githubFileStore.updateFileContent(targetFile, serializeTodos(newData));
    githubFileStore.saveFile(targetFile);
    setName('');
    setDueDate('');
  };

  const handleRemove = (ms: Milestone) => {
    const openFiles = githubFileStore.openFiles.peek();
    for (const fp of allFilePaths) {
      const f = openFiles[fp];
      if (!f) continue;
      const d = parseTodos(f.content);
      if (d.milestones.some((m) => m.id === ms.id)) {
        const newData = removeMilestone(d, ms.id);
        githubFileStore.updateFileContent(fp, serializeTodos(newData));
        githubFileStore.saveFile(fp);
        break;
      }
    }
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop dismiss pattern
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop dismiss pattern
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" onClick={onClose}>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: stop propagation */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: stop propagation */}
      <div
        className="relative w-full max-w-lg p-6 rounded-[20px] border border-[var(--k-edge)] bg-[var(--k-card)] shadow-[var(--k-lift-2)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <MonoHeader>Milestones</MonoHeader>
          <button
            type="button"
            onClick={onClose}
            className="hover:text-[var(--los-accent)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Existing milestones */}
        <div className="space-y-2 mb-6">
          {milestones.length === 0 && (
            <MonoText className="text-[var(--los-muted)] text-xs">No milestones yet.</MonoText>
          )}
          {milestones.map((ms) => (
            <div
              key={ms.id}
              className="flex items-center justify-between border border-[var(--los-border)] px-3 py-2"
            >
              <div>
                <MonoText className="text-sm">{ms.name}</MonoText>
                {ms.dueDate && (
                  <MonoText className="text-k-chip text-[var(--los-muted)]">
                    Due: {ms.dueDate}
                  </MonoText>
                )}
                <MonoText className="text-k-chip text-[var(--los-muted)] opacity-60">
                  !{ms.id}
                </MonoText>
              </div>
              <button
                type="button"
                onClick={() => handleRemove(ms)}
                className="text-[var(--k-mut)] hover:text-[var(--k-bad)] transition-colors p-1"
                title="Remove milestone"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>

        {/* Add new milestone */}
        <div className="border-t border-[var(--los-border)] pt-4 space-y-3">
          <MonoLabel>Add milestone</MonoLabel>
          <input
            type="text"
            value={name}
            onInput={(e) => setName(e.currentTarget.value)}
            placeholder="Milestone name"
            className="w-full bg-transparent border border-[var(--los-border)] focus:border-[var(--los-accent)] px-3 py-2 text-sm font-mono outline-none transition-colors"
          />
          <input
            type="date"
            value={dueDate}
            onInput={(e) => setDueDate(e.currentTarget.value)}
            className="w-full bg-transparent border border-[var(--los-border)] focus:border-[var(--los-accent)] px-3 py-2 text-sm font-mono outline-none transition-colors"
          />
          {allFilePaths.length > 1 && (
            <select
              value={targetFile}
              onChange={(e) => setTargetFile(e.currentTarget.value)}
              className="w-full bg-[var(--los-bg)] border border-[var(--los-border)] px-3 py-2 text-sm font-mono focus:border-[var(--los-accent)] outline-none"
            >
              {allFilePaths.map((fp) => (
                <option key={fp} value={fp}>
                  {fp.split('/').pop()}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleAdd}
            disabled={!name.trim()}
            className="w-full py-2 bg-[var(--los-accent)] text-black text-xs font-mono font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
          >
            Add milestone
          </button>
        </div>
      </div>
    </div>
  );
};

const URL_RE = /https?:\/\/[^\s]+/g;

function renderTextWithLinks(text: string) {
  const parts: (string | JSX.Element)[] = [];
  let last = 0;
  URL_RE.lastIndex = 0;
  for (const m of text.matchAll(URL_RE)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(
      <a
        key={m.index}
        href={m[0]}
        target="_blank"
        rel="noopener noreferrer"
        className="underline text-[var(--los-accent)] break-all"
        onClick={(e) => e.stopPropagation()}
      >
        {m[0]}
      </a>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// ─── KanbanCard ───────────────────────────────────────────────────────────────

const KanbanCard = ({
  agg,
  onStatusChange,
  onOpenFile,
  onMove,
  onEditText,
  onCyclePriority,
  onSetDue,
  otherFilePaths,
  borderColor,
}: {
  agg: AggregatedItem;
  onStatusChange: (filePath: string, itemIndex: number, newStatus: TodoStatus) => void;
  onCyclePriority?: (filePath: string, itemIndex: number) => void;
  onSetDue?: (filePath: string, itemIndex: number, due?: TodoDue, repeat?: TodoRepeat) => void;
  onOpenFile?: (path: string) => void;
  onMove?: (targetFilePath: string) => void;
  onEditText?: (filePath: string, itemIndex: number, text: string) => void;
  otherFilePaths?: string[];
  borderColor?: string;
}) => {
  const { item, filePath } = agg;
  const fileName = fileLabel(filePath);
  const promptRefFile = item.prompt?.refFile;
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [editingDue, setEditingDue] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [repeatState, setRepeatState] = useState<RepeatState>(NO_REPEAT);
  const moveMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showMoveMenu) return;
    const handler = (e: MouseEvent) => {
      if (moveMenuRef.current && !moveMenuRef.current.contains(e.target as Node)) {
        setShowMoveMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showMoveMenu]);

  const handleDragStart = (e: DragEvent) => {
    e.dataTransfer?.setData(
      'text/plain',
      JSON.stringify({ filePath: agg.filePath, itemIndex: agg.itemIndex }),
    );
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  };

  const badge = dueBadge(item);
  const openDueEditor = () => {
    setDueDate(item.dueDate ?? '');
    setDueTime(item.dueTime ?? '');
    setRepeatState(stateOf(item.repeat, item.dueDate));
    setEditingDue(true);
  };

  const canMove = onMove && otherFilePaths && otherFilePaths.length > 0;

  const nextLabel = sentence(STATUS_LABELS[NEXT_STATUS[item.status]]);
  const hasActions = Boolean(
    onEditText || (onSetDue && !editingDue) || (promptRefFile && onOpenFile) || canMove,
  );
  const inputCls =
    'h-8 rounded-lg bg-[var(--k-pane)] px-2 text-k-meta text-[var(--k-fg)] outline-none focus-visible:outline-2 focus-visible:outline-[var(--k-acc)] disabled:opacity-40';

  return (
    <Card
      draggable={!editing}
      onDragStart={editing ? undefined : handleDragStart}
      style={borderColor ? { borderColor } : undefined}
      class={cn(
        'group gap-2 overflow-visible p-4',
        editing ? 'cursor-default' : 'cursor-grab active:cursor-grabbing active:opacity-50',
      )}
    >
      {editing ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: stop propagation wrapper
        // biome-ignore lint/a11y/useKeyWithClickEvents: stop propagation wrapper
        <div className="flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
          <Textarea
            aria-label="Task text"
            autoFocus
            class="resize-y"
            value={editText}
            onInput={(e) => setEditText(e.currentTarget.value)}
          />
          <div className="flex gap-2">
            <AtomButton
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                const trimmed = editText.trim();
                if (trimmed && onEditText) onEditText(filePath, agg.itemIndex, trimmed);
                setEditing(false);
              }}
            >
              Save
            </AtomButton>
            <AtomButton
              size="sm"
              kind="ghost"
              onClick={(e) => {
                e.stopPropagation();
                setEditing(false);
              }}
            >
              Cancel
            </AtomButton>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2">
            <p
              data-card-title
              className="min-w-0 flex-1 break-words text-k-body text-[var(--k-fg)]"
            >
              {renderTextWithLinks(item.text)}
            </p>
            {onCyclePriority && (
              <PriorityBadge
                priority={item.priority}
                onCycle={() => onCyclePriority(filePath, agg.itemIndex)}
              />
            )}
          </div>

          {(item.tags.length > 0 || item.milestoneId || badge || (item.repeat && item.dueDate)) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {item.tags.map((t) => (
                <Chip key={t} kind="label" hue={hueOf(t)}>
                  {t}
                </Chip>
              ))}
              {item.milestoneId && <Chip kind="selected">!{item.milestoneId}</Chip>}
              {badge && (
                <button
                  type="button"
                  title="Edit due date"
                  disabled={!onSetDue}
                  onClick={(e) => {
                    e.stopPropagation();
                    openDueEditor();
                  }}
                  className="rounded-full"
                >
                  <Chip kind={badge.kind}>{badge.label}</Chip>
                </button>
              )}
              {item.repeat && item.dueDate && <RepeatIcon repeat={item.repeat} />}
            </div>
          )}

          {editingDue && onSetDue && (
            // biome-ignore lint/a11y/noStaticElementInteractions: stop propagation wrapper
            // biome-ignore lint/a11y/useKeyWithClickEvents: stop propagation wrapper
            <div
              className="flex flex-wrap items-center gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <input
                type="date"
                aria-label="Due date"
                value={dueDate}
                onInput={(e) => {
                  const value = e.currentTarget.value;
                  setDueDate(value);
                  if (!value) {
                    setDueTime('');
                    setRepeatState(NO_REPEAT);
                  }
                }}
                className={inputCls}
              />
              <input
                type="time"
                aria-label="Due time"
                value={dueTime}
                disabled={!dueDate}
                onInput={(e) => setDueTime(e.currentTarget.value)}
                className={inputCls}
              />
              <RepeatFields dueDate={dueDate} value={repeatState} onChange={setRepeatState} />
              <div className="flex w-full gap-2">
                <AtomButton
                  size="sm"
                  disabled={!dueDate}
                  onClick={() => {
                    onSetDue(
                      filePath,
                      agg.itemIndex,
                      { date: dueDate, time: dueTime || undefined },
                      buildRepeat(repeatState, dueDate),
                    );
                    setEditingDue(false);
                  }}
                >
                  Save
                </AtomButton>
                {item.dueDate && (
                  <AtomButton
                    size="sm"
                    kind="ghost"
                    onClick={() => {
                      onSetDue(filePath, agg.itemIndex, undefined);
                      setEditingDue(false);
                    }}
                  >
                    Clear
                  </AtomButton>
                )}
                <AtomButton size="sm" kind="ghost" onClick={() => setEditingDue(false)}>
                  Cancel
                </AtomButton>
              </div>
            </div>
          )}

          {/* File name and actions share one cell: the actions replace the name on hover, so
              neither is squeezed into a narrow card. */}
          <div className="relative flex min-h-7 items-center">
            <span
              data-card-file
              title={filePath}
              className={cn(
                'min-w-0 flex-1 truncate text-k-meta text-[var(--k-mut)] transition-opacity',
                hasActions &&
                  !showMoveMenu &&
                  'group-hover:opacity-0 group-focus-within:opacity-0 [@media(hover:none)]:opacity-100',
              )}
            >
              {fileName}
            </span>
            <div
              className={cn(
                'absolute inset-0 flex items-center justify-end gap-1 transition-opacity',
                showMoveMenu
                  ? 'opacity-100'
                  : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100',
              )}
            >
              {onEditText && (
                <IconButton
                  label="Edit text"
                  size={28}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditText(item.text);
                    setEditing(true);
                  }}
                >
                  <Pencil size={14} />
                </IconButton>
              )}
              {onSetDue && !editingDue && (
                <IconButton
                  label="Set due date"
                  size={28}
                  onClick={(e) => {
                    e.stopPropagation();
                    openDueEditor();
                  }}
                >
                  <CalendarDays size={14} />
                </IconButton>
              )}
              {promptRefFile && onOpenFile && (
                <IconButton
                  label={`Open prompt: ${promptRefFile}`}
                  size={28}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFile(promptRefFile);
                  }}
                >
                  <FileText size={14} />
                </IconButton>
              )}
              {canMove && (
                <div ref={moveMenuRef} className="relative">
                  <IconButton
                    label="Move to another file"
                    size={28}
                    aria-expanded={showMoveMenu}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowMoveMenu((v) => !v);
                    }}
                  >
                    <FolderInput size={14} />
                  </IconButton>
                  {showMoveMenu && (
                    <div className="absolute bottom-full right-0 z-50 mb-1 max-h-48 min-w-[160px] overflow-y-auto rounded-xl border border-[var(--k-edge)] bg-[var(--k-card)] py-1 shadow-[var(--k-lift-2)]">
                      {otherFilePaths.map((fp) => {
                        const { dir, name } = formatFilePath(fp);
                        return (
                          <button
                            key={fp}
                            type="button"
                            onClick={() => {
                              onMove(fp);
                              setShowMoveMenu(false);
                            }}
                            className="w-full px-3 py-2 text-left text-k-meta leading-snug transition-colors hover:bg-[var(--k-paper2)]"
                          >
                            {dir && <span className="block text-[var(--k-mut)]">{dir}</span>}
                            <span className="text-[var(--k-fg)]">{name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              <AtomButton
                size="sm"
                kind="ghost"
                title={`Move to ${nextLabel.toLowerCase()}`}
                onClick={() => onStatusChange(filePath, agg.itemIndex, NEXT_STATUS[item.status])}
              >
                {nextLabel} →
              </AtomButton>
            </div>
          </div>
        </>
      )}
    </Card>
  );
};

// ─── AssignMilestonePanel ─────────────────────────────────────────────────────

const AssignMilestonePanel = ({
  filePath,
  data,
  onSave,
  onClose,
}: {
  filePath: string;
  data: TodoData;
  onSave: (itemIndex: number, milestoneId: string | undefined) => void;
  onClose: () => void;
}) => {
  const [selectedMilestoneId, setSelectedMilestoneId] = useState(data.milestones[0]?.id ?? '');

  const activeItems = data.items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.status === 'backlog' || item.status === 'in-progress');

  const fileName = fileLabel(filePath);
  const selectedMilestone = data.milestones.find((m) => m.id === selectedMilestoneId);

  return (
    <div className="flex-1 overflow-hidden flex flex-col">
      {/* Assign toolbar */}
      <div className="h-12 border-b border-[var(--los-border)] flex items-center gap-4 px-6 shrink-0 bg-[var(--los-accent)]/5">
        <Tags size={14} className="text-[var(--los-accent)] shrink-0" />
        <MonoText className="text-xs text-[var(--los-accent)] font-bold">Assign milestone</MonoText>
        <MonoText className="text-k-chip text-[var(--los-muted)]">{fileName}</MonoText>
        <div className="flex-1" />
        {data.milestones.length > 1 && (
          <select
            value={selectedMilestoneId}
            onChange={(e) => setSelectedMilestoneId(e.currentTarget.value)}
            className="bg-[var(--los-bg)] border border-[var(--los-accent)]/40 text-xs font-mono px-2 py-1 focus:border-[var(--los-accent)] outline-none text-[var(--los-fg)]"
          >
            {data.milestones.map((m) => (
              <option key={m.id} value={m.id}>
                !{m.id}
                {m.dueDate ? ` · ${m.dueDate}` : ''}
              </option>
            ))}
          </select>
        )}
        {data.milestones.length === 1 && selectedMilestone && (
          <div className="flex items-center gap-1.5 border border-[var(--los-accent)]/40 px-2 py-1">
            <MonoText className="text-xs text-[var(--los-accent)]">
              !{selectedMilestone.id}
            </MonoText>
            {selectedMilestone.dueDate && (
              <MonoText className="text-k-chip text-[var(--los-muted)]">
                · {selectedMilestone.dueDate}
              </MonoText>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 text-k-chip font-mono border border-[var(--los-border)] px-2 py-1 text-[var(--los-muted)] hover:border-[var(--los-fg)] hover:text-[var(--los-fg)] transition-colors"
        >
          <X size={10} />
          Done
        </button>
      </div>

      {/* Item list */}
      <div className="flex-1 overflow-y-auto">
        {activeItems.length === 0 && (
          <div className="flex items-center justify-center h-32 text-[var(--los-muted)]">
            <MonoText className="text-xs">No active todos in this file.</MonoText>
          </div>
        )}
        {activeItems.map(({ item, idx }) => {
          const isAssigned = item.milestoneId === selectedMilestoneId;
          const hasOtherMilestone = item.milestoneId && item.milestoneId !== selectedMilestoneId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSave(idx, isAssigned ? undefined : selectedMilestoneId)}
              className={cn(
                'w-full flex items-center gap-4 px-6 py-3 border-b border-[var(--los-border)] text-left transition-colors hover:bg-white/5',
                isAssigned && 'bg-[var(--los-accent)]/5',
              )}
            >
              {/* Checkbox indicator */}
              <div
                className={cn(
                  'w-4 h-4 shrink-0 border flex items-center justify-center transition-colors',
                  isAssigned
                    ? 'border-[var(--los-accent)] bg-[var(--los-accent)]'
                    : 'border-[var(--los-border)]',
                )}
              >
                {isAssigned && <CheckCircle2 size={10} className="text-black" />}
              </div>

              <MonoText className="flex-1 text-xs break-words">{item.text}</MonoText>

              <div className="flex items-center gap-2 shrink-0">
                {/* Status */}
                <span className="text-k-chip font-mono text-[var(--los-muted)]">
                  {sentence(STATUS_LABELS[item.status])}
                </span>
                {/* Current milestone (if different from selected) */}
                {hasOtherMilestone && (
                  <span className="text-k-chip font-mono text-[var(--los-muted)] border border-[var(--los-border)] px-1">
                    !{item.milestoneId}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ─── KanbanBoard ──────────────────────────────────────────────────────────────

const Pill = ({
  pressed,
  onClick,
  title,
  dot,
  compact,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  title?: string;
  dot?: string;
  compact?: boolean;
  children: ComponentChildren;
}) => (
  <button
    type="button"
    aria-pressed={pressed}
    title={title}
    onClick={onClick}
    className={cn(
      'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-k-ui transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]',
      compact ? 'h-8' : 'h-9',
      pressed
        ? 'bg-[var(--k-acc-sub)] text-[var(--k-acc-text)]'
        : 'bg-[var(--k-pane)] text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]',
    )}
  >
    {dot && (
      <span
        data-dot
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full"
        style={{ background: dot }}
      />
    )}
    {children}
  </button>
);

export interface KanbanBoardProps {
  onAnalyticsClick?: () => void;
  onCreateFile?: (path: string, content: string) => Promise<void>;
  onOpenFile?: (path: string) => void;
  /** Initial view; the header toggle switches it. */
  view?: 'kanban' | 'streams';
}

export const KanbanBoard = ({
  onAnalyticsClick,
  onCreateFile,
  onOpenFile,
  view: initialView = 'kanban',
}: KanbanBoardProps) => {
  const openFiles = githubFileStore.openFiles.value;
  const tree = githubFileStore.tree.value;
  const remoteConfig = layoutStore.remoteConfig.value;

  // When navigating directly to /board, the tree may not be loaded yet.
  // The dashboard normally triggers loadTree(), so we do it here if needed.
  useEffect(() => {
    if (githubFileStore.tree.peek().length === 0) {
      githubFileStore.loadTree();
    }
  }, []);

  // When navigating directly to /board, the dashboard config may not be loaded yet.
  // Load it from the tree if available and not already in the store.
  useEffect(() => {
    if (!tree || tree.length === 0) return;
    if (layoutStore.remoteConfig.peek()) return; // already loaded by Dashboard

    const CONFIG_PATH = `${githubFileStore.appFolder.peek()}/.dashboard.config.json`;
    const configItem = tree.find((t) => t.path === CONFIG_PATH);

    const loadConfig = async () => {
      if (configItem) {
        try {
          let content = githubFileStore.openFiles.peek()[CONFIG_PATH]?.content;
          if (!content) {
            await githubFileStore.openFile(CONFIG_PATH);
            content = githubFileStore.openFiles.peek()[CONFIG_PATH]?.content;
          }
          if (content) {
            layoutStore.remoteConfig.value = JSON.parse(content);
            return;
          }
        } catch {
          // fall through to default
        }
      }
      layoutStore.remoteConfig.value = {
        version: 1,
        dashboards: [{ id: 'default', name: 'Main' }],
        entries: [],
        files: { recentlyOpened: [] },
      };
    };

    loadConfig();
  }, [tree]);

  const [milestoneFilter, setMilestoneFilter] = useState<string>('');
  const [dueFilter, setDueFilter] = useState<DueFilter>('all');
  const [boardSort, setBoardSort] = useState<BoardSort>('newest');
  const [showUpcoming, setShowUpcoming] = useState(false);
  const [showMilestoneManager, setShowMilestoneManager] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);
  const [dragOverStatus, setDragOverStatus] = useState<TodoStatus | null>(null);
  const [focusedFiles, setFocusedFiles] = useState<Set<string>>(new Set());
  const [assignMode, setAssignMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showRecentOnly, setShowRecentOnly] = useState<Record<TodoStatus, boolean>>({
    backlog: false,
    'in-progress': false,
    done: true,
    rejected: true,
  });
  const [colorMode, setColorMode] = useState(false);
  const [view, setView] = useState<'kanban' | 'streams'>(initialView);
  const [streamMode, setStreamMode] = useState<StreamMode>('active');
  const [streamSort, setStreamSort] = useState<StreamSort>('count');
  const streams = view === 'streams';
  const [scope, setScope] = usePersistedScope('board');

  // Find .todos.md files assigned to any workspace in the dashboard config.
  // Falls back to scanning the full tree only when no config is available.
  // The inbox file (.kh/inbox.todos.md) is always included if it exists in the tree.
  const todoFilePaths = useMemo(() => {
    const appFolder = githubFileStore.appFolder.peek();
    const inboxPath = `${appFolder}/inbox.todos.md`;
    let paths: string[];
    if (remoteConfig) {
      paths = [
        ...new Set(
          remoteConfig.entries.filter((e) => e.path.endsWith('.todos.md')).map((e) => e.path),
        ),
      ];
    } else {
      paths = (tree ?? []).filter((t) => t.path.endsWith('.todos.md')).map((t) => t.path);
    }
    // Always surface the inbox if it exists in the tree but isn't already listed
    if ((tree ?? []).some((t) => t.path === inboxPath) && !paths.includes(inboxPath)) {
      paths = [inboxPath, ...paths];
    }
    return withBusinessFiles(paths, tree ?? [], '.todos.md', scope);
  }, [remoteConfig, tree, scope]);

  useEffect(() => {
    setFocusedFiles((prev) => pruneFocus(prev, todoFilePaths));
  }, [todoFilePaths]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tree is a trigger, not a read: a new remote sha must re-run the freshness check
  useEffect(() => {
    for (const path of todoFilePaths) {
      githubFileStore.ensureFresh(path);
    }
  }, [todoFilePaths, tree]);

  // Parse all open todo files
  const parsedFiles = useMemo<{ path: string; data: TodoData }[]>(() => {
    return todoFilePaths
      .filter((p) => openFiles[p]?.content !== undefined)
      .map((p) => ({ path: p, data: parseTodos(openFiles[p]?.content ?? '') }));
  }, [todoFilePaths, openFiles]);

  // Collect all milestones across all files
  const allMilestones = useMemo<Milestone[]>(() => {
    const seen = new Set<string>();
    const result: Milestone[] = [];
    for (const { data } of parsedFiles) {
      for (const m of data.milestones) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          result.push(m);
        }
      }
    }
    return result.sort((a, b) => ((a.dueDate ?? '') < (b.dueDate ?? '') ? -1 : 1));
  }, [parsedFiles]);

  const upcomingMilestone = useMemo(() => getUpcomingMilestone(allMilestones), [allMilestones]);

  // Aggregate all items
  const allItems = useMemo<AggregatedItem[]>(() => {
    const result: AggregatedItem[] = [];
    for (const { path, data } of parsedFiles) {
      if (focusedFiles.size > 0 && !focusedFiles.has(path)) continue;
      data.items.forEach((item, idx) => {
        if (milestoneFilter && item.milestoneId !== milestoneFilter) return;
        if (showUpcoming && upcomingMilestone && item.milestoneId !== upcomingMilestone.id) return;
        if (!matchesDueFilter(item, dueFilter)) return;
        if (!matchesBoardSearch(item, searchQuery)) return;
        result.push({ item, itemIndex: idx, filePath: path });
      });
    }
    return result;
  }, [
    parsedFiles,
    milestoneFilter,
    showUpcoming,
    upcomingMilestone,
    focusedFiles,
    searchQuery,
    dueFilter,
  ]);

  const focusedFileData = useMemo(() => {
    if (focusedFiles.size !== 1) return null;
    const fp = [...focusedFiles][0] ?? '';
    return parsedFiles.find((f) => f.path === fp)?.data ?? null;
  }, [parsedFiles, focusedFiles]);

  // Sort file paths by most recently added item (newest first)
  const sortedFilePaths = useMemo(() => {
    return [...todoFilePaths].sort((a, b) => {
      const latestOf = (fp: string) =>
        parsedFiles
          .find((f) => f.path === fp)
          ?.data.items.map((i) => i.createdAt ?? '')
          .filter(Boolean)
          .sort()
          .at(-1) ?? '';
      return latestOf(b).localeCompare(latestOf(a));
    });
  }, [todoFilePaths, parsedFiles]);

  // Assign a stable color to each file path (based on sorted order)
  const fileColors = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    sortedFilePaths.forEach((fp, i) => {
      map[fp] = listDot(i);
    });
    return map;
  }, [sortedFilePaths]);

  const handleStatusChange = (filePath: string, itemIndex: number, newStatus: TodoStatus) => {
    const file = openFiles[filePath];
    if (!file) return;
    const data = parseTodos(file.content);
    const newData = setStatus(data, itemIndex, newStatus);
    githubFileStore.updateFileContent(filePath, serializeTodos(newData));
    githubFileStore.saveFile(filePath);
  };

  const handleStreamAdd = (filePath: string, text: string) => {
    const file = openFiles[filePath];
    if (!file) return;
    githubFileStore.updateFileContent(
      filePath,
      addTodoEntry(file.content, { text, position: 'top' }),
    );
    githubFileStore.saveFile(filePath);
  };

  const handleStreamMove = (filePath: string, from: number, to: number) => {
    const file = openFiles[filePath];
    if (!file) return;
    githubFileStore.updateFileContent(
      filePath,
      serializeTodos(moveTodo(parseTodos(file.content), from, to)),
    );
    githubFileStore.saveFile(filePath);
  };

  const handleCyclePriority = (filePath: string, itemIndex: number) => {
    const file = openFiles[filePath];
    if (!file) return;
    const data = parseTodos(file.content);
    const item = data.items[itemIndex];
    if (!item) return;
    const newData = setTodoPriority(data, item.id, cyclePriority(item.priority));
    githubFileStore.updateFileContent(filePath, serializeTodos(newData));
    githubFileStore.saveFile(filePath);
  };

  const handleSetDue = (
    filePath: string,
    itemIndex: number,
    due?: TodoDue,
    repeat?: TodoRepeat,
  ) => {
    const file = openFiles[filePath];
    if (!file) return;
    const data = parseTodos(file.content);
    const item = data.items[itemIndex];
    if (!item) return;
    // A recurrence needs a due date to anchor on, so clearing the date clears the repeat too.
    const dated = setTodoDue(data, item.id, due);
    const next = setTodoRepeat(dated, item.id, due ? repeat : undefined);
    githubFileStore.updateFileContent(filePath, serializeTodos(next));
    githubFileStore.saveFile(filePath);
  };

  const handleColorChange = (filePath: string, color?: TodoColor) => {
    const file = openFiles[filePath];
    if (!file) return;
    githubFileStore.updateFileContent(
      filePath,
      serializeTodos(setTodoColor(parseTodos(file.content), color)),
    );
    githubFileStore.saveFile(filePath);
  };

  // An explicit file color wins; the palette toggle only fills in files without one.
  const cardBorder = (filePath: string): string | undefined => {
    const data = parsedFiles.find((f) => f.path === filePath)?.data;
    return (data && fileColorHex(data)) ?? (colorMode ? fileColors[filePath] : undefined);
  };

  const handleEditText = (filePath: string, itemIndex: number, text: string) => {
    const file = openFiles[filePath];
    if (!file) return;
    const data = parseTodos(file.content);
    const newData = updateTodoText(data, itemIndex, text);
    githubFileStore.updateFileContent(filePath, serializeTodos(newData));
    githubFileStore.saveFile(filePath);
  };

  const handleAssignMilestone = (itemIndex: number, milestoneId: string | undefined) => {
    if (focusedFiles.size !== 1) return;
    const fp = [...focusedFiles][0] ?? '';
    const file = openFiles[fp];
    if (!file) return;
    const data = parseTodos(file.content);
    const newData = setMilestone(data, itemIndex, milestoneId);
    githubFileStore.updateFileContent(fp, serializeTodos(newData));
    githubFileStore.saveFile(fp);
  };

  const handleAddTask = async (
    filePath: string,
    text: string,
    tags: string[],
    promptRefFile?: string,
  ) => {
    const file = openFiles[filePath];
    if (!file) return;
    const prompt = promptRefFile ? { lines: [], refFile: promptRefFile } : undefined;
    githubFileStore.updateFileContent(filePath, addTodoEntry(file.content, { text, tags, prompt }));
    await githubFileStore.saveFile(filePath);
  };

  const handleMoveTodo = async (
    sourceFilePath: string,
    itemIndex: number,
    targetFilePath: string,
  ) => {
    if (!openFiles[sourceFilePath] || !openFiles[targetFilePath]) return;
    if (sourceFilePath === targetFilePath) return;
    // Captured now: the index may point elsewhere once core reconciles or retries the transform.
    const dragged = parseTodos(openFiles[sourceFilePath]?.content ?? '').items[itemIndex];
    if (!dragged) return;
    try {
      // One commit for both files: two separate saves could leave the item in both or neither.
      // The transform sees the freshest contents (core reconciles before calling it).
      await githubFileStore.commitTransform(
        [sourceFilePath, targetFilePath],
        (contents) => moveTodoChanges(contents, sourceFilePath, targetFilePath, dragged),
        `Move todo to ${targetFilePath}`,
      );
    } catch (e) {
      githubFileStore.error.value = e instanceof Error ? e.message : String(e);
    }
  };

  const isLoading = todoFilePaths.some((p) => !openFiles[p]);

  const selectCls =
    'h-9 min-w-0 max-w-[200px] rounded-full bg-[var(--k-pane)] px-3 text-k-ui text-[var(--k-fg2)] outline-none focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]';
  const scopeOptions: { value: Scope; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'business', label: 'Business' },
    { value: 'personal', label: 'Personal' },
  ];

  return (
    <div className="flex h-full w-full max-w-[1280px] flex-col overflow-hidden px-4 pt-4 md:px-6 md:pt-6 min-[1280px]:px-10 min-[1280px]:pt-10">
      <PageHeader
        title={streams ? 'Streams' : 'Kanban board'}
        eyebrow="Tasks"
        actions={
          onAnalyticsClick && (
            <AtomButton onClick={onAnalyticsClick} title="Todo analytics">
              <BarChart2 size={16} />
              Analytics
            </AtomButton>
          )
        }
      />

      {/* Controls: one wrapping row, every control 36 px high. */}
      <div className="mb-4 flex shrink-0 flex-wrap items-center gap-2">
        <Segmented
          label="Board view"
          value={view}
          onChange={setView}
          options={[
            { value: 'kanban', label: 'Kanban' },
            { value: 'streams', label: 'Streams' },
          ]}
        />
        <Segmented label="Show" value={scope} onChange={setScope} options={scopeOptions} />

        <div className="flex h-9 min-w-[160px] max-w-xs flex-1 items-center gap-2 rounded-full bg-[var(--k-pane)] px-3 focus-within:outline-2 focus-within:outline-[var(--k-acc)]">
          <Search size={14} className="shrink-0 text-[var(--k-mut)]" />
          <input
            type="text"
            aria-label="Search tasks"
            value={searchQuery}
            onInput={(e) => setSearchQuery(e.currentTarget.value)}
            placeholder="Search tasks…"
            className="min-w-0 flex-1 bg-transparent text-k-ui text-[var(--k-fg)] outline-none placeholder:text-[var(--k-mut)]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="shrink-0 text-[var(--k-mut)] hover:text-[var(--k-fg)] transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {streams ? (
          <>
            <Segmented
              label="Stream state"
              value={streamMode}
              onChange={setStreamMode}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'closed', label: 'Closed' },
              ]}
            />
            <Segmented
              label="Stream order"
              value={streamSort}
              onChange={setStreamSort}
              options={[
                { value: 'count', label: 'Most items' },
                { value: 'newest', label: 'Newest' },
              ]}
            />
          </>
        ) : (
          <>
            {todoFilePaths.length > 1 ? (
              <FileSelect
                value={focusedFiles.size === 1 ? ([...focusedFiles][0] ?? '') : ''}
                options={todoFilePaths}
                onChange={(fp) => {
                  setFocusedFiles(fp ? new Set([fp]) : new Set());
                  setAssignMode(false);
                }}
              />
            ) : (
              <span className="text-k-meta text-[var(--k-mut)]">
                {todoFilePaths.length} file{todoFilePaths.length !== 1 ? 's' : ''}
              </span>
            )}
            {focusedFiles.size === 1 && focusedFileData && (
              <FileColorPicker
                color={focusedFileData.color}
                label={fileLabel([...focusedFiles][0] ?? '')}
                onChange={(c) => handleColorChange([...focusedFiles][0] ?? '', c)}
              />
            )}
            {focusedFiles.size === 1 &&
              focusedFileData &&
              focusedFileData.milestones.length > 0 && (
                <Pill pressed={assignMode} onClick={() => setAssignMode((v) => !v)}>
                  <Tags size={14} />
                  Assign
                </Pill>
              )}
            {upcomingMilestone && (
              <Pill
                pressed={showUpcoming}
                onClick={() => setShowUpcoming((v) => !v)}
                title={`Next milestone: ${upcomingMilestone.name}${upcomingMilestone.dueDate ? ` (${upcomingMilestone.dueDate})` : ''}`}
              >
                <CalendarDays size={14} />
                Upcoming
              </Pill>
            )}

            {allMilestones.length > 0 && (
              <select
                aria-label="Filter by milestone"
                value={milestoneFilter}
                onChange={(e) => {
                  setMilestoneFilter(e.currentTarget.value);
                  setShowUpcoming(false);
                }}
                className={selectCls}
              >
                <option value="">All milestones</option>
                {allMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    !{m.id}
                    {m.dueDate ? ` · ${m.dueDate}` : ''}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by due date"
              value={dueFilter}
              onChange={(e) => setDueFilter(e.currentTarget.value as DueFilter)}
              className={selectCls}
            >
              {(Object.keys(DUE_FILTER_LABELS) as DueFilter[]).map((f) => (
                <option key={f} value={f}>
                  {DUE_FILTER_LABELS[f]}
                </option>
              ))}
            </select>

            <Segmented
              label="Sort cards"
              value={boardSort}
              onChange={setBoardSort}
              options={[
                { value: 'newest', label: 'Newest' },
                { value: 'due', label: 'Due' },
              ]}
            />

            <Pill
              pressed={colorMode}
              onClick={() => setColorMode((v) => !v)}
              title="Toggle list colors"
            >
              <Palette size={14} />
              Color
            </Pill>

            <AtomButton kind="ghost" class="h-9" onClick={() => setShowMilestoneManager(true)}>
              <Pencil size={14} />
              Milestones
            </AtomButton>
          </>
        )}
      </div>

      {/* List filter chips */}
      {!streams && todoFilePaths.length > 1 && (
        <div className="mb-4 flex shrink-0 items-center gap-2 overflow-x-auto pb-1">
          <Pill
            pressed={focusedFiles.size === 0}
            onClick={() => setFocusedFiles(new Set())}
            compact
          >
            All
          </Pill>
          {sortedFilePaths.map((fp) => {
            const name = fileLabel(fp);
            const isActive = focusedFiles.has(fp);
            const color = colorMode ? fileColors[fp] : undefined;
            return (
              <Pill
                key={fp}
                compact
                pressed={isActive}
                dot={color}
                title={fp}
                onClick={() =>
                  setFocusedFiles((prev) => {
                    const next = new Set(prev);
                    if (next.has(fp)) next.delete(fp);
                    else next.add(fp);
                    return next;
                  })
                }
              >
                {name}
              </Pill>
            );
          })}
        </div>
      )}

      {/* Assign Mode */}
      {assignMode && focusedFiles.size === 1 && focusedFileData ? (
        <AssignMilestonePanel
          filePath={[...focusedFiles][0] ?? ''}
          data={focusedFileData}
          onSave={handleAssignMilestone}
          onClose={() => setAssignMode(false)}
        />
      ) : null}

      {/* Board */}
      {!assignMode && isLoading ? (
        <div className="flex flex-1 items-center justify-center text-[var(--k-mut)]">
          <MonoText>Loading todo files…</MonoText>
        </div>
      ) : !assignMode && todoFilePaths.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-[var(--k-mut)]">
          <MonoText>No .todos.md files found in this repository.</MonoText>
        </div>
      ) : streams ? (
        <StreamsBoard
          files={parsedFiles}
          searchQuery={searchQuery}
          mode={streamMode}
          sort={streamSort}
          onStatusChange={handleStatusChange}
          onAddItem={handleStreamAdd}
          onMoveItem={handleStreamMove}
          onCyclePriority={handleCyclePriority}
          onColorChange={handleColorChange}
          onOpenFile={onOpenFile}
        />
      ) : !assignMode ? (
        <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto overflow-y-hidden pb-4">
          {COLUMNS.map((col) => {
            const colItems = allItems.filter((a) => a.item.status === col.status);
            const aged = filterByAge(colItems, showRecentOnly[col.status]);
            const filteredItems =
              boardSort === 'due'
                ? sortByDue(aged)
                : aged.sort((a, b) =>
                    (b.item.createdAt ?? '').localeCompare(a.item.createdAt ?? ''),
                  );
            const ColIcon = col.icon;
            const isFiltered = showRecentOnly[col.status];
            return (
              <div
                key={col.status}
                className={cn(
                  'flex min-w-[240px] flex-1 flex-col rounded-[20px] bg-[var(--k-pane)] transition-colors',
                  dragOverStatus === col.status && 'bg-[var(--k-acc-sub)]',
                )}
              >
                <div className="flex h-12 shrink-0 items-center gap-2 px-4">
                  <ColIcon size={14} className={col.colorClass} />
                  <h2 className="min-w-0 truncate text-k-row text-[var(--k-fg)]">{col.label}</h2>
                  <span className="text-k-meta tabular-nums text-[var(--k-mut)]">
                    {isFiltered && filteredItems.length !== colItems.length
                      ? `${filteredItems.length}/${colItems.length}`
                      : colItems.length}
                  </span>
                  <div className="ml-auto flex items-center gap-1">
                    {col.status === 'backlog' && (
                      <IconButton label="Add task" size={28} onClick={() => setShowAddTask(true)}>
                        <Plus size={14} />
                      </IconButton>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setShowRecentOnly((prev) => ({
                          ...prev,
                          [col.status]: !prev[col.status],
                        }))
                      }
                      aria-pressed={isFiltered}
                      className={cn(
                        'h-7 whitespace-nowrap rounded-full px-2.5 text-k-meta transition-colors',
                        isFiltered
                          ? 'bg-[var(--k-acc-sub)] text-[var(--k-acc-text)]'
                          : 'text-[var(--k-mut)] hover:bg-[var(--k-paper2)]',
                      )}
                      title={
                        isFiltered
                          ? 'Showing last 2 weeks · click to show all'
                          : 'Showing all · click to show last 2 weeks'
                      }
                    >
                      {isFiltered ? 'Last 2 weeks' : 'All time'}
                    </button>
                  </div>
                </div>

                {/* biome-ignore lint/a11y/noStaticElementInteractions: drag-and-drop target column */}
                <div
                  className="min-h-0 flex-1 overflow-y-auto rounded-b-[20px]"
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                    setDragOverStatus(col.status);
                  }}
                  onDragLeave={(e) => {
                    // Only clear if leaving the column entirely (not entering a child)
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDragOverStatus(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStatus(null);
                    try {
                      const { filePath, itemIndex } = JSON.parse(
                        e.dataTransfer?.getData('text/plain') ?? '',
                      );
                      handleStatusChange(filePath, itemIndex, col.status);
                    } catch {
                      // ignore malformed drag data
                    }
                  }}
                >
                  {filteredItems.length === 0 ? (
                    <div className="flex items-center justify-center h-16 text-[var(--k-mut)] text-k-meta">
                      Nothing here
                    </div>
                  ) : (
                    // Age dividers would break the due order, so due sort shows one flat list.
                    (boardSort === 'due' ? AGE_BUCKETS.slice(0, 1) : AGE_BUCKETS).map((bucket) => {
                      const bucketItems = filteredItems.filter(
                        (a) => boardSort === 'due' || getAgeBucket(a.item.createdAt) === bucket.key,
                      );
                      if (bucketItems.length === 0) return null;
                      return (
                        <div key={bucket.key}>
                          {bucket.label && (
                            <p className="px-4 pb-1 pt-3 text-k-meta text-[var(--k-mut)]">
                              {bucket.label}
                            </p>
                          )}
                          <div className="flex flex-col gap-3 px-3 pb-3 pt-1">
                            {bucketItems.map((agg) => (
                              <KanbanCard
                                key={`${agg.filePath}-${agg.itemIndex}`}
                                agg={agg}
                                onStatusChange={handleStatusChange}
                                onOpenFile={onOpenFile}
                                onEditText={handleEditText}
                                onCyclePriority={handleCyclePriority}
                                onSetDue={handleSetDue}
                                onMove={
                                  todoFilePaths.length > 1
                                    ? (targetPath) =>
                                        handleMoveTodo(agg.filePath, agg.itemIndex, targetPath)
                                    : undefined
                                }
                                otherFilePaths={todoFilePaths.filter((fp) => fp !== agg.filePath)}
                                borderColor={cardBorder(agg.filePath)}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {showMilestoneManager && (
        <MilestoneManager
          milestones={allMilestones}
          allFilePaths={todoFilePaths}
          onClose={() => setShowMilestoneManager(false)}
        />
      )}

      {showAddTask && (
        <AddTaskModal
          todoFilePaths={sortedFilePaths}
          parsedFiles={parsedFiles}
          initialFilePath={focusedFiles.size === 1 ? ([...focusedFiles][0] ?? '') : ''}
          onClose={() => setShowAddTask(false)}
          onAdd={handleAddTask}
          onCreateFile={onCreateFile}
          onOpenFile={onOpenFile}
        />
      )}
    </div>
  );
};
