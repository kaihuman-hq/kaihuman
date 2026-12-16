import { githubFileStore, layoutStore } from '@kaihuman/core';
import {
  type ActionLogEntry,
  type ActionLogFile,
  addActionLogEntry,
  parseActionLog,
  serializeActionLog,
} from '@kaihuman/formats';
import { ArrowLeft, ListChecks, Plus, Search, X } from 'lucide-preact';
import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cn } from '../../utils';
import { Button, IconButton } from '../Atoms/Button';
import { Card } from '../Atoms/Card';
import { EmptyState } from '../Atoms/EmptyState';
import { Field, Select, Textarea } from '../Atoms/Field';
import { PageHeader } from '../Atoms/PageHeader';
import { Segmented } from '../Atoms/Segmented';
import {
  actionLogLabel,
  formatActionLogPath,
  usePersistedScope,
  withBusinessFiles,
} from '../scope-files';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AggregatedEntry {
  entry: ActionLogEntry;
  filePath: string;
  entryIndex: number;
}

export interface ActionLogViewProps {
  onNavigateBack?: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-');
  const d = new Date(Number(year), Number(month) - 1, Number(day));
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// ─── MovePicker ───────────────────────────────────────────────────────────────

const MovePicker = ({
  otherFilePaths,
  onMove,
}: {
  otherFilePaths: string[];
  onMove: (targetPath: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <Button
        kind="ghost"
        size="sm"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        Move
      </Button>
      {open && (
        <div className="absolute bottom-full right-0 z-50 mb-1 max-h-48 min-w-[160px] overflow-y-auto rounded-xl border border-[var(--k-edge)] bg-[var(--k-card)] py-1 shadow-[var(--k-lift-2)]">
          {otherFilePaths.map((fp) => {
            const { dir, name } = formatActionLogPath(fp);
            return (
              <button
                key={fp}
                type="button"
                onClick={() => {
                  onMove(fp);
                  setOpen(false);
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
  );
};

// ─── EntryRow ─────────────────────────────────────────────────────────────────

const EntryRow = ({
  agg,
  otherFilePaths,
  onMove,
}: {
  agg: AggregatedEntry;
  otherFilePaths: string[];
  onMove?: (targetPath: string) => void;
}) => {
  const fileName = actionLogLabel(agg.filePath);
  const time = agg.entry.timestamp.slice(11, 16); // HH:mm

  return (
    <Card class="group mb-2 flex-row items-start gap-3 overflow-visible px-4 py-3">
      <span className="w-11 shrink-0 pt-0.5 text-k-time tabular-nums text-[var(--k-mut)]">
        {time}
      </span>
      <p data-entry-text className="min-w-0 flex-1 break-words text-k-body text-[var(--k-fg)]">
        {agg.entry.description}
      </p>
      <div className="flex shrink-0 items-center gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
        <span className="text-k-meta text-[var(--k-mut)]">{fileName}</span>
        {onMove && otherFilePaths.length > 0 && (
          <MovePicker otherFilePaths={otherFilePaths} onMove={onMove} />
        )}
      </div>
    </Card>
  );
};

// ─── AddEntryPanel ────────────────────────────────────────────────────────────

// The Textarea atom does not forward refs, so the field is found by id.
const focusDescription = () => document.getElementById('al-desc')?.focus();

const AddEntryPanel = ({
  filePaths,
  defaultFile,
  onAdd,
  onClose,
}: {
  filePaths: string[];
  defaultFile: string;
  onAdd: (filePath: string, description: string, tags: string[]) => Promise<void>;
  onClose: () => void;
}) => {
  const [selectedFile, setSelectedFile] = useState(defaultFile);
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    focusDescription();
  }, []);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const desc = description.trim();
    if (!desc || saving) return;
    setSaving(true);
    try {
      const parsedTags = tags
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').toLowerCase())
        .filter(Boolean);
      await onAdd(selectedFile, desc, parsedTags);
      setDescription('');
      setTags('');
      focusDescription();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card as="section" class="mb-4 shrink-0 gap-3">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex items-end gap-3">
          <Select
            label="File"
            id="al-file"
            value={selectedFile}
            onChange={(e) => setSelectedFile(e.currentTarget.value)}
            class="flex-1"
          >
            {filePaths.map((fp) => {
              const { dir, name } = formatActionLogPath(fp);
              return (
                <option key={fp} value={fp}>
                  {dir}
                  {name}
                </option>
              );
            })}
          </Select>
          <IconButton label="Close" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>

        <Textarea
          id="al-desc"
          aria-label="What happened"
          value={description}
          onInput={(e) => setDescription(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit(e);
          }}
          placeholder="What happened? Use #tags inline or below"
          rows={3}
          class="resize-none"
        />

        <div className="flex items-center gap-3">
          <Field
            id="al-tags"
            aria-label="Tags"
            type="text"
            value={tags}
            onInput={(e) => setTags(e.currentTarget.value)}
            placeholder="#tag1 #tag2 (optional)"
            class="flex-1"
          />
          <Button type="submit" disabled={!description.trim() || saving}>
            {saving ? 'Saving…' : 'Log it'}
          </Button>
        </div>
        <span className="text-k-meta text-[var(--k-mut)]">⌘↵ or Ctrl+↵ to save</span>
      </form>
    </Card>
  );
};

// ─── ActionLogView ────────────────────────────────────────────────────────────

export const ActionLogView = ({ onNavigateBack }: ActionLogViewProps) => {
  const tree = githubFileStore.tree.value;
  const openFiles = githubFileStore.openFiles.value;
  const remoteConfig = layoutStore.remoteConfig.value;

  const [search, setSearch] = useState('');
  const [scope, setScope] = usePersistedScope('actionlog');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // ── Load tree on direct navigation ──────────────────────────────────────────
  useEffect(() => {
    if (githubFileStore.tree.peek().length === 0) {
      githubFileStore.loadTree();
    }
  }, []);

  // ── Load config if navigated here directly ───────────────────────────────────
  useEffect(() => {
    if (!tree || tree.length === 0) return;
    if (layoutStore.remoteConfig.peek()) return;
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
          /* fall through */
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

  // ── Compute file paths ───────────────────────────────────────────────────────
  const inboxPath = useMemo(() => `${githubFileStore.appFolder.peek()}/inbox.actionlog.md`, []);

  const actionLogFilePaths = useMemo(() => {
    let paths: string[];
    if (remoteConfig) {
      paths = [
        ...new Set(
          remoteConfig.entries.filter((e) => e.path.endsWith('.actionlog.md')).map((e) => e.path),
        ),
      ];
    } else {
      paths = (tree ?? []).filter((t) => t.path.endsWith('.actionlog.md')).map((t) => t.path);
    }
    if ((tree ?? []).some((t) => t.path === inboxPath) && !paths.includes(inboxPath)) {
      paths = [inboxPath, ...paths];
    }
    return withBusinessFiles(paths, tree ?? [], '.actionlog.md', scope);
  }, [remoteConfig, tree, inboxPath, scope]);

  // Files available for the "add" form: all loaded + inbox (even if not yet created)
  const addableFiles = useMemo(() => {
    const paths = [...actionLogFilePaths];
    if (!paths.includes(inboxPath)) paths.unshift(inboxPath);
    return paths;
  }, [actionLogFilePaths, inboxPath]);

  // ── Open files ───────────────────────────────────────────────────────────────
  useEffect(() => {
    for (const path of actionLogFilePaths) {
      githubFileStore.ensureFresh(path);
    }
  }, [actionLogFilePaths]);

  // ── Parse files ──────────────────────────────────────────────────────────────
  const parsedFiles = useMemo(
    () =>
      actionLogFilePaths
        .filter((p) => openFiles[p])
        .map((p) => ({ path: p, data: parseActionLog(openFiles[p]?.content ?? '') })),
    [actionLogFilePaths, openFiles],
  );

  // ── Aggregate + sort entries ─────────────────────────────────────────────────
  const aggregatedEntries = useMemo<AggregatedEntry[]>(
    () =>
      parsedFiles
        .flatMap(({ path, data }) =>
          data.entries.map((entry, idx) => ({ entry, filePath: path, entryIndex: idx })),
        )
        .sort((a, b) => b.entry.timestamp.localeCompare(a.entry.timestamp)),
    [parsedFiles],
  );

  // ── All tags with frequency ──────────────────────────────────────────────────
  const allTags = useMemo(() => {
    const freq: Record<string, number> = {};
    for (const { entry } of aggregatedEntries) {
      for (const tag of entry.tags) {
        freq[tag] = (freq[tag] ?? 0) + 1;
      }
    }
    return Object.entries(freq).sort((a, b) => b[1] - a[1]);
  }, [aggregatedEntries]);

  // ── Filter ───────────────────────────────────────────────────────────────────
  const filteredEntries = useMemo(() => {
    const q = search.toLowerCase();
    return aggregatedEntries.filter((agg) => {
      if (activeTag && !agg.entry.tags.includes(activeTag)) return false;
      if (q && !agg.entry.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [aggregatedEntries, activeTag, search]);

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleAddEntry = async (filePath: string, description: string, tags: string[]) => {
    const existingFile = githubFileStore.openFiles.peek()[filePath];
    const serialized = addActionLogEntry(existingFile?.content ?? '', { description, tags });
    if (existingFile) {
      githubFileStore.updateFileContent(filePath, serialized);
      await githubFileStore.saveFile(filePath);
    } else {
      await githubFileStore.createFile(filePath, serialized);
    }
  };

  const handleMoveEntry = async (
    sourceFilePath: string,
    entryIndex: number,
    targetFilePath: string,
  ) => {
    const sourceFile = githubFileStore.openFiles.peek()[sourceFilePath];
    const targetFile = githubFileStore.openFiles.peek()[targetFilePath];
    if (!sourceFile || !targetFile) return;
    const sourceData = parseActionLog(sourceFile.content);
    const entry = sourceData.entries[entryIndex];
    if (!entry) return;
    const newSourceData: ActionLogFile = {
      ...sourceData,
      entries: sourceData.entries.filter((_, i) => i !== entryIndex),
    };
    const targetData = parseActionLog(targetFile.content);
    // Insert preserving chronological order
    const merged = [...targetData.entries, entry].sort((a, b) =>
      a.timestamp.localeCompare(b.timestamp),
    );
    const newTargetData: ActionLogFile = { ...targetData, entries: merged };
    githubFileStore.updateFileContent(sourceFilePath, serializeActionLog(newSourceData));
    await githubFileStore.saveFile(sourceFilePath);
    githubFileStore.updateFileContent(targetFilePath, serializeActionLog(newTargetData));
    await githubFileStore.saveFile(targetFilePath);
  };

  // ── Loading / empty states ───────────────────────────────────────────────────
  const isLoading = actionLogFilePaths.length > 0 && actionLogFilePaths.some((p) => !openFiles[p]);
  const isEmpty = !isLoading && actionLogFilePaths.length === 0;

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full w-full max-w-[1280px] flex-col overflow-hidden px-4 pt-4 md:px-6 md:pt-6 min-[1280px]:px-10 min-[1280px]:pt-10">
      <PageHeader
        title="Action log"
        eyebrow="Logs"
        actions={
          <>
            {onNavigateBack && (
              <Button kind="ghost" onClick={onNavigateBack}>
                <ArrowLeft size={16} />
                Back
              </Button>
            )}
            <Button aria-pressed={showAdd} onClick={() => setShowAdd((v) => !v)}>
              <Plus size={16} />
              Add entry
            </Button>
          </>
        }
      />

      {/* Add entry panel */}
      {showAdd && (
        <AddEntryPanel
          filePaths={addableFiles}
          defaultFile={inboxPath}
          onAdd={handleAddEntry}
          onClose={() => setShowAdd(false)}
        />
      )}

      {/* Search + tag filter */}
      <div className="mb-4 flex shrink-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Show"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: 'All' },
              { value: 'business', label: 'Business' },
              { value: 'personal', label: 'Personal' },
            ]}
          />
          <div className="flex h-9 min-w-[160px] max-w-sm flex-1 items-center gap-2 rounded-full bg-[var(--k-pane)] px-3 focus-within:outline-2 focus-within:outline-[var(--k-acc)]">
            <Search size={14} className="shrink-0 text-[var(--k-mut)]" />
            <input
              type="text"
              aria-label="Search entries"
              value={search}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Search entries…"
              className="min-w-0 flex-1 bg-transparent text-k-ui text-[var(--k-fg)] outline-none placeholder:text-[var(--k-mut)]"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="shrink-0 text-[var(--k-mut)] hover:text-[var(--k-fg)]"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {allTags.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                aria-pressed={activeTag === tag}
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={cn(
                  'inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-k-chip transition-colors',
                  activeTag === tag
                    ? 'bg-[var(--k-acc-sub)] text-[var(--k-acc-text)]'
                    : 'bg-[var(--k-pane)] text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]',
                )}
              >
                {tag}
                <span className="text-[var(--k-mut)]">{count}</span>
              </button>
            ))}
            {activeTag && (
              <button
                type="button"
                onClick={() => setActiveTag(null)}
                className="inline-flex items-center gap-1 text-k-chip text-[var(--k-mut)] hover:text-[var(--k-fg)]"
              >
                <X size={12} />
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* Entry list */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-6">
        {isLoading && (
          <div className="flex h-32 items-center justify-center">
            <p className="text-k-body text-[var(--k-mut)]">Loading action logs…</p>
          </div>
        )}
        {isEmpty && (
          <EmptyState
            icon={<ListChecks />}
            title="No action logs yet"
            text="Add .actionlog.md files to your dashboard config, or use Add entry to create the inbox."
          />
        )}
        {!isLoading && !isEmpty && filteredEntries.length === 0 && (
          <div className="flex h-32 items-center justify-center">
            <p className="text-k-body text-[var(--k-mut)]">No entries match your filter.</p>
          </div>
        )}
        {!isLoading &&
          filteredEntries.map((agg, i) => {
            const date = agg.entry.timestamp.slice(0, 10);
            const prevDate = i > 0 ? filteredEntries[i - 1]?.entry.timestamp.slice(0, 10) : null;
            const showDateSep = date !== prevDate;
            return (
              <Fragment key={`${agg.filePath}-${agg.entryIndex}`}>
                {showDateSep && (
                  <h2 className="sticky top-0 z-10 bg-[var(--k-bg)] pb-2 pt-4 text-k-headline text-[var(--k-fg)]">
                    {formatDate(date)}
                  </h2>
                )}
                <EntryRow
                  agg={agg}
                  otherFilePaths={actionLogFilePaths.filter((fp) => fp !== agg.filePath)}
                  onMove={
                    actionLogFilePaths.length > 1
                      ? (targetPath) => handleMoveEntry(agg.filePath, agg.entryIndex, targetPath)
                      : undefined
                  }
                />
              </Fragment>
            );
          })}
      </div>

      {/* Footer stats */}
      {!isLoading && aggregatedEntries.length > 0 && (
        <div className="flex shrink-0 items-center gap-4 py-3">
          <span className="text-k-meta text-[var(--k-mut)]">
            {filteredEntries.length === aggregatedEntries.length
              ? `${aggregatedEntries.length} entries`
              : `${filteredEntries.length} of ${aggregatedEntries.length} entries`}
            {' · '}
            {actionLogFilePaths.length} file{actionLogFilePaths.length !== 1 ? 's' : ''}
          </span>
        </div>
      )}
    </div>
  );
};
