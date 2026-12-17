import {
  cyclePriority,
  PRIORITY_LABELS,
  TODO_COLOR_HEX,
  TODO_COLORS,
  type TodoColor,
  type TodoData,
  type TodoPriority,
} from '@kaihuman/formats';
import { Palette } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { cn } from '../../utils';

const PRIORITY_GLYPH: Record<TodoPriority, string> = {
  high: '!',
  'super-high': '!!',
  'ultra-high': '!!!',
};

export const priorityMark = (p: TodoPriority | undefined): { glyph: string; title: string } => {
  const next = cyclePriority(p);
  const hint = `click: ${next ? PRIORITY_LABELS[next].toLowerCase() : 'clear'}`;
  if (!p) return { glyph: '!', title: `Set priority (${hint})` };
  return { glyph: PRIORITY_GLYPH[p], title: `${PRIORITY_LABELS[p]} priority (${hint})` };
};

export const fileColorHex = (data: Pick<TodoData, 'color'>): string | undefined =>
  data.color ? TODO_COLOR_HEX[data.color] : undefined;

/** Click cycles none → ! → !! → !!! → none; unset stays faint so it can be found. */
export const PriorityBadge = ({
  priority,
  onCycle,
}: {
  priority?: TodoPriority;
  onCycle: () => void;
}) => {
  const m = priorityMark(priority);
  return (
    <button
      type="button"
      title={m.title}
      aria-label={m.title}
      onClick={(e) => {
        e.stopPropagation();
        onCycle();
      }}
      data-priority={priority ?? 'none'}
      className={cn(
        'inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full px-2 text-k-chip bg-[var(--k-pane)] text-[var(--k-fg2)] hover:bg-[var(--k-paper2)] transition-colors',
        !priority && 'opacity-40 group-hover:opacity-100 group-focus-within:opacity-100',
      )}
    >
      {priority && <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--k-warn)]" />}
      {m.glyph}
    </button>
  );
};

export const FileColorPicker = ({
  color,
  onChange,
  label,
}: {
  color?: TodoColor;
  onChange: (color?: TodoColor) => void;
  label: string;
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

  const pick = (c?: TodoColor) => {
    onChange(c);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative shrink-0 flex items-center">
      <button
        type="button"
        title={`File color: ${color ?? 'none'}`}
        aria-label={`Color for ${label}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={color ? { backgroundColor: TODO_COLOR_HEX[color] } : undefined}
        className={cn(
          'flex items-center justify-center rounded-full transition-colors',
          color
            ? 'w-3 h-3 border border-[var(--k-line2)] hover:border-[var(--k-fg)]'
            : 'w-4 h-4 text-[var(--k-mut)] hover:text-[var(--k-fg)]',
        )}
      >
        {!color && <Palette size={12} aria-hidden="true" />}
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 grid grid-cols-6 gap-1 p-1.5 bg-[var(--k-card)] border border-[var(--k-edge)] rounded-xl shadow-[var(--k-lift-2)]">
          <button
            type="button"
            title="No color"
            aria-label="No color"
            onClick={() => pick(undefined)}
            className={cn(
              'w-4 h-4 rounded-full border border-[var(--k-line2)] text-k-chip leading-none text-[var(--k-mut)]',
              !color && 'ring-1 ring-[var(--k-fg)]',
            )}
          >
            ×
          </button>
          {TODO_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={c}
              onClick={() => pick(c)}
              style={{ backgroundColor: TODO_COLOR_HEX[c] }}
              className={cn('w-4 h-4 rounded-full', color === c && 'ring-1 ring-[var(--k-fg)]')}
            />
          ))}
        </div>
      )}
    </div>
  );
};
