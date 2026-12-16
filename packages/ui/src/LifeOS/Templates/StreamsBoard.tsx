import {
  actionsFor,
  keepOrder,
  type StreamFile,
  type StreamMode,
  type StreamSort,
  sortStreams,
  streamItems,
  type TodoColor,
  type TodoStatus,
} from '@kaihuman/formats';
import { CheckCircle2, Circle, PlayCircle, XCircle } from 'lucide-preact';
import { useRef, useState } from 'preact/hooks';
import { cn } from '../../utils';
import { Card } from '../Atoms/Card';
import { fileLabel } from '../scope-files';
import { FileColorPicker, PriorityBadge } from './TodoMarks';

export {
  actionsFor,
  type StreamFile,
  type StreamMode,
  type StreamSort,
  sortStreams,
  streamItems,
} from '@kaihuman/formats';

// Status reads from the icon and its label; only in progress gets the warn colour.
const STATUS_UI: Record<TodoStatus, { icon: typeof Circle; text: string; title: string }> = {
  backlog: { icon: Circle, text: 'text-[var(--k-mut)]', title: 'Backlog' },
  'in-progress': { icon: PlayCircle, text: 'text-[var(--k-warn)]', title: 'In progress' },
  done: { icon: CheckCircle2, text: 'text-[var(--k-acc-text)]', title: 'Done' },
  rejected: { icon: XCircle, text: 'text-[var(--k-mut)]', title: 'Rejected' },
};

export interface StreamsBoardProps {
  files: StreamFile[];
  searchQuery: string;
  mode?: StreamMode;
  sort?: StreamSort;
  onStatusChange: (path: string, index: number, status: TodoStatus) => void;
  onAddItem: (path: string, text: string) => void;
  onMoveItem: (path: string, from: number, to: number) => void;
  onCyclePriority: (path: string, index: number) => void;
  onColorChange: (path: string, color?: TodoColor) => void;
  onOpenFile?: (path: string) => void;
}

const StreamTile = ({
  file,
  mode,
  searchQuery,
  onStatusChange,
  onAddItem,
  onMoveItem,
  onCyclePriority,
  onColorChange,
  onOpenFile,
}: Omit<StreamsBoardProps, 'files' | 'sort'> & { file: StreamFile; mode: StreamMode }) => {
  const [draft, setDraft] = useState('');
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const rows = streamItems(file.data, mode, searchQuery);

  const endDrag = () => {
    setDragFrom(null);
    setOverIndex(null);
  };

  return (
    <Card as="section" class="h-[40vh] min-h-[260px] min-w-0 gap-0 p-0">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 px-4">
        <FileColorPicker
          color={file.data.color}
          label={fileLabel(file.path)}
          onChange={(c) => onColorChange(file.path, c)}
        />
        <button
          type="button"
          onClick={() => onOpenFile?.(file.path)}
          disabled={!onOpenFile}
          title={file.path}
          className="min-w-0 flex-1 truncate text-left text-k-row text-[var(--k-fg)] hover:text-[var(--k-acc-text)] transition-colors"
        >
          {fileLabel(file.path)}
        </button>
        <span className="shrink-0 text-k-meta tabular-nums text-[var(--k-mut)]">{rows.length}</span>
      </header>
      {mode === 'active' && (
        <input
          type="text"
          value={draft}
          placeholder="Add item…"
          aria-label={`Add item to ${fileLabel(file.path)}`}
          onInput={(e) => setDraft(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.isComposing) return;
            const text = draft.trim();
            if (!text) return;
            onAddItem(file.path, text);
            setDraft('');
          }}
          className="mx-4 mb-2 h-9 shrink-0 rounded-full bg-[var(--k-pane)] px-3.5 text-k-body text-[var(--k-fg)] outline-none placeholder:text-[var(--k-mut)] focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]"
        />
      )}
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {rows.map(({ item, index }) => {
          const ui = STATUS_UI[item.status];
          const Icon = ui.icon;
          const showLine = dragFrom !== null && overIndex === index && dragFrom !== index;
          return (
            <li
              key={index}
              draggable
              onDragStart={(e) => {
                setDragFrom(index);
                e.dataTransfer?.setData('text/plain', `stream:${file.path}:${index}`);
                if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                // Only this tile's own drag may land here.
                if (dragFrom === null) return;
                e.preventDefault();
                setOverIndex(index);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null && dragFrom !== index) onMoveItem(file.path, dragFrom, index);
                endDrag();
              }}
              onDragEnd={endDrag}
              className={cn(
                'group relative flex cursor-grab items-start gap-2 rounded-xl px-2 py-1.5 hover:bg-[var(--k-paper2)]',
                showLine &&
                  (dragFrom !== null && dragFrom < index
                    ? 'border-b-2 border-b-[var(--k-acc)]'
                    : 'border-t-2 border-t-[var(--k-acc)]'),
              )}
            >
              <Icon size={14} className={cn('mt-1 shrink-0', ui.text)} aria-label={ui.title} />
              <PriorityBadge
                priority={item.priority}
                onCycle={() => onCyclePriority(file.path, index)}
              />
              <p
                data-row-title
                className="min-w-0 flex-1 break-words text-k-body text-[var(--k-fg)]"
              >
                {item.text}
              </p>
              <div className="hidden group-hover:flex group-focus-within:flex items-center gap-1 shrink-0">
                {actionsFor(item.status).map((s) => {
                  const A = STATUS_UI[s];
                  const ActionIcon = A.icon;
                  return (
                    <button
                      key={s}
                      type="button"
                      title={`Mark ${A.title.toLowerCase()}`}
                      aria-label={`Mark ${A.title.toLowerCase()}`}
                      onClick={() => onStatusChange(file.path, index, s)}
                      className={cn('opacity-70 hover:opacity-100 transition-opacity', A.text)}
                    >
                      <ActionIcon size={13} />
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
        {rows.length === 0 && (
          <li className="px-2 py-3 text-k-meta text-[var(--k-mut)]">Nothing here</li>
        )}
      </ul>
    </Card>
  );
};

export const StreamsBoard = ({
  files,
  mode = 'active',
  sort = 'count',
  searchQuery,
  ...handlers
}: StreamsBoardProps) => {
  // Sort once, then keep that order while the page is open: re-sorting after every
  // status change would move tiles around while the user is working in them.
  // Only an explicit change of sort, mode or search sorts again.
  const key = `${sort}|${mode}|${searchQuery ?? ''}`;
  const frozen = useRef<{ key: string; order: string[] } | null>(null);
  if (frozen.current?.key !== key) {
    frozen.current = {
      key,
      order: sortStreams(files, sort, mode, searchQuery).map((f) => f.path),
    };
  }
  return (
    <div className="flex-1 overflow-y-auto pb-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {keepOrder(sortStreams(files, sort, mode, searchQuery), frozen.current.order).map(
          (file) => (
            <StreamTile
              key={file.path}
              file={file}
              mode={mode}
              searchQuery={searchQuery}
              {...handlers}
            />
          ),
        )}
      </div>
    </div>
  );
};
