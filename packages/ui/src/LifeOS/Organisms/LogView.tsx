import { ChevronLeft, ChevronRight } from 'lucide-preact';
import { useMemo, useState } from 'preact/hooks';
import { cn } from '../../utils';
import { MonoLabel, MonoText } from '../Atoms/Typography';

function isComplex(v: unknown): v is object {
  return typeof v === 'object' && v !== null;
}

function cellDisplay(v: unknown): string {
  if (isComplex(v)) {
    const s = JSON.stringify(v);
    return s.length > 80 ? `${s.slice(0, 80)}…` : s;
  }
  return String(v ?? '');
}

const PAGE_SIZE = 50;

const TIMESTAMP_KEYS = ['timestamp', 'time', 'ts', 'date'];
const LEVEL_KEYS = ['level', 'severity'];

function levelColor(val: string): string {
  const v = val.toLowerCase();
  if (v === 'error' || v === 'fatal') return 'text-[var(--k-bad)]';
  if (v === 'warn' || v === 'warning') return 'text-[var(--k-warn)]';
  if (v === 'info') return 'text-[var(--k-fg2)]';
  return 'text-[var(--k-mut)]';
}

export interface LogViewProps {
  entries: Record<string, unknown>[];
}

export const LogView = ({ entries }: LogViewProps) => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [expandedRow, setExpandedRow] = useState<Record<string, unknown> | null>(null);

  const columns = useMemo(() => {
    const keySet = new Set<string>();
    for (const e of entries) {
      for (const k of Object.keys(e)) keySet.add(k);
    }
    const tsKey = TIMESTAMP_KEYS.find((k) => keySet.has(k));
    const lvlKey = LEVEL_KEYS.find((k) => keySet.has(k));
    const rest = [...keySet].filter((k) => k !== tsKey && k !== lvlKey).sort();
    return [tsKey, lvlKey, ...rest].filter((k): k is string => k !== undefined);
  }, [entries]);

  const reversed = useMemo(() => [...entries].reverse(), [entries]);

  const filtered = useMemo(() => {
    if (!search.trim()) return reversed;
    const q = search.toLowerCase();
    return reversed.filter((row) =>
      Object.values(row).some((v) =>
        String(v ?? '')
          .toLowerCase()
          .includes(q),
      ),
    );
  }, [reversed, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paged = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const lvlKey = LEVEL_KEYS.find((k) => columns.includes(k));

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-[var(--k-pane)]">
      <div className="flex items-center gap-3 p-2 border-b border-[var(--k-edge)]">
        <input
          type="text"
          placeholder="Search logs..."
          className="flex-1 bg-[var(--k-pane)] border border-[var(--k-edge)] rounded-[14px] px-3 py-2 text-k-body text-[var(--k-fg)] focus:outline-none focus:border-[var(--k-acc)] placeholder:text-[var(--k-mut)]"
          value={search}
          // biome-ignore lint/a11y/noAutofocus: log search is the primary action in LOG mode
          autoFocus
          onInput={(e) => {
            setSearch(e.currentTarget.value);
            setPage(0);
          }}
        />
        <MonoLabel className="text-k-meta shrink-0">{filtered.length} entries</MonoLabel>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-[var(--k-pane)] z-10">
            <tr>
              {columns.map((col) => (
                <th key={col} className="p-2 border-b border-[var(--k-edge)] whitespace-nowrap">
                  <MonoLabel className="text-k-meta">{col}</MonoLabel>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.map((row, i) => {
              const hasComplex = Object.values(row).some(isComplex);
              const isExpanded = expandedRow === row;
              return (
                <>
                  <tr
                    // biome-ignore lint/suspicious/noArrayIndexKey: page-relative index is stable within this render
                    key={i}
                    onClick={() => hasComplex && setExpandedRow(isExpanded ? null : row)}
                    className={cn(
                      'border-b border-[var(--k-edge)]/50 transition-colors last:border-0',
                      hasComplex
                        ? 'cursor-pointer hover:bg-[var(--k-paper2)]'
                        : 'hover:bg-[var(--k-paper2)]',
                      isExpanded && 'bg-[var(--k-paper2)]',
                    )}
                  >
                    {columns.map((col) => {
                      const raw = row[col];
                      const val = cellDisplay(raw);
                      const isLevel = col === lvlKey;
                      return (
                        <td
                          key={col}
                          className="p-2 max-w-[300px]"
                          title={isComplex(raw) ? JSON.stringify(raw) : val}
                        >
                          {isLevel ? (
                            <span className={cn('text-k-body capitalize', levelColor(val))}>
                              {val}
                            </span>
                          ) : (
                            <MonoText
                              className={cn(
                                'text-k-body truncate block',
                                isComplex(raw) && 'text-[var(--k-fg2)]',
                              )}
                            >
                              {val}
                            </MonoText>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {isExpanded && (
                    <tr
                      // biome-ignore lint/suspicious/noArrayIndexKey: page-relative index is stable within this render
                      key={`${i}-expanded`}
                    >
                      <td colSpan={columns.length} className="p-0">
                        <div className="p-3 border-b border-[var(--k-edge)] bg-[var(--k-pane)]">
                          <div className="flex flex-col gap-2">
                            {Object.entries(row).map(([key, val]) => {
                              if (!isComplex(val)) return null;
                              return (
                                <div key={key}>
                                  <MonoLabel className="text-k-meta text-[var(--k-mut)] mb-1 block">
                                    {key}
                                  </MonoLabel>
                                  <pre className="text-k-body text-[var(--k-fg)] whitespace-pre-wrap break-all bg-[var(--k-paper2)] p-3 rounded-[14px]">
                                    {JSON.stringify(val, null, 2)}
                                  </pre>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
            {paged.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="p-8 text-center">
                  <MonoText className="text-[var(--k-mut)]">No entries match</MonoText>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--k-edge)] shrink-0">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={safePage === 0}
            className="p-1 text-[var(--k-mut)] hover:text-[var(--k-fg)] disabled:opacity-30"
          >
            <ChevronLeft size={16} strokeWidth={1.7} />
          </button>
          <MonoText className="text-k-meta text-[var(--k-mut)] tabular-nums">
            {safePage + 1} / {totalPages} ({filtered.length} entries)
          </MonoText>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={safePage >= totalPages - 1}
            className="p-1 text-[var(--k-mut)] hover:text-[var(--k-fg)] disabled:opacity-30"
          >
            <ChevronRight size={16} strokeWidth={1.7} />
          </button>
        </div>
      )}
    </div>
  );
};
