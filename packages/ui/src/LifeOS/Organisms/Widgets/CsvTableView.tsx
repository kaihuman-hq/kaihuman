import {
  type CsvSort,
  csvCellText as cellDisplay,
  csvTableRows,
  isComplexCell as isComplex,
  nextCsvSort,
  pageCsvRows,
  parseCsvTable,
  setCsvFilter,
} from '@kaihuman/formats';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Filter } from 'lucide-preact';
import { useMemo, useState } from 'preact/hooks';
import { cn } from '../../../utils';
import { MonoLabel, MonoText } from '../../Atoms/Typography';

export interface CsvTableViewProps {
  content?: string;
  data?: { headers: string[]; rows: unknown[][] };
}

export const CsvTableView = ({ content, data }: CsvTableViewProps) => {
  const [sortConfig, setSortConfig] = useState<CsvSort | null>(null);
  const [filters, setFilters] = useState<Record<number, string>>({});
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(0);
  const [expandedRow, setExpandedRow] = useState<unknown[] | null>(null);

  const { headers, rows } = useMemo(() => {
    if (data) return data;
    if (!content) return { headers: [], rows: [] as unknown[][] };
    return parseCsvTable(content);
  }, [content, data]);

  const sortedRows = useMemo(
    () => csvTableRows(rows, filters, sortConfig),
    [rows, filters, sortConfig],
  );

  const { rows: pagedRows, page: safePage, totalPages } = pageCsvRows(sortedRows, page);

  const handleSort = (index: number) => {
    setPage(0);
    setSortConfig(nextCsvSort(sortConfig, index));
  };

  const handleFilterChange = (index: number, value: string) => {
    setPage(0);
    setFilters((prev) => setCsvFilter(prev, index, value));
  };

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-[var(--k-pane)]">
      {/* Toolbar */}
      <div className="flex items-center justify-between p-2 border-b border-[var(--k-edge)]">
        <MonoLabel className="text-k-meta">{sortedRows.length} rows</MonoLabel>
        <button
          type="button"
          onClick={() => setShowFilters(!showFilters)}
          className={cn(
            'p-1 rounded hover:bg-[var(--k-edge)] transition-colors',
            showFilters ? 'text-[var(--k-fg2)]' : 'text-[var(--k-mut)]',
          )}
          title="Toggle Filters"
        >
          <Filter size={16} strokeWidth={1.7} />
        </button>
      </div>

      {/* Table Container */}
      <div className="flex-1 overflow-auto custom-scrollbar">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-[var(--k-pane)] z-10 shadow-sm">
            <tr>
              {headers.map((header, i) => (
                <th
                  key={`h-${i}-${header}`}
                  className="p-2 border-b border-[var(--k-edge)] min-w-[100px]"
                >
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      className="flex items-center gap-2 hover:text-[var(--k-fg)] w-full text-left group"
                      onClick={() => handleSort(i)}
                    >
                      <MonoLabel className="text-k-meta truncate">{header}</MonoLabel>
                      <span
                        className={cn(
                          'opacity-0 transition-opacity',
                          sortConfig?.key === i
                            ? 'opacity-100 text-[var(--k-fg2)]'
                            : 'group-hover:opacity-50',
                        )}
                      >
                        {sortConfig?.key === i && sortConfig.direction === 'desc' ? (
                          <ArrowDown size={16} strokeWidth={1.7} />
                        ) : (
                          <ArrowUp size={16} strokeWidth={1.7} />
                        )}
                      </span>
                    </button>

                    {showFilters && (
                      <input
                        type="text"
                        placeholder={`Filter ${header}...`}
                        className="w-full bg-[var(--k-pane)] border border-[var(--k-edge)] rounded-[14px] px-2 py-1 text-k-meta text-[var(--k-fg)] focus:outline-none focus:border-[var(--k-acc)]"
                        value={filters[i] || ''}
                        onInput={(e) => handleFilterChange(i, e.currentTarget.value)}
                        onClick={(e) => e.stopPropagation()}
                      />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((row, rowIdx) => {
              const hasComplex = row.some(isComplex);
              const isExpanded = expandedRow === row;
              return (
                <>
                  <tr
                    // biome-ignore lint/suspicious/noArrayIndexKey: page-relative index is stable within this render
                    key={rowIdx}
                    onClick={() => hasComplex && setExpandedRow(isExpanded ? null : row)}
                    className={cn(
                      'transition-colors border-b border-[var(--k-edge)]/50 last:border-0',
                      hasComplex
                        ? 'cursor-pointer hover:bg-[var(--k-paper2)]'
                        : 'hover:bg-[var(--k-paper2)]',
                      isExpanded && 'bg-[var(--k-paper2)]',
                    )}
                  >
                    {headers.map((header, cIndex) => {
                      const val = row[cIndex];
                      const display = cellDisplay(val);
                      return (
                        <td
                          key={`c-${cIndex}-${header}`}
                          className="p-2 truncate max-w-[200px]"
                          title={isComplex(val) ? JSON.stringify(val) : display}
                        >
                          <MonoText
                            className={cn('text-k-body', isComplex(val) && 'text-[var(--k-fg2)]')}
                          >
                            {display}
                          </MonoText>
                        </td>
                      );
                    })}
                  </tr>
                  {isExpanded && (
                    <tr
                      // biome-ignore lint/suspicious/noArrayIndexKey: page-relative index is stable within this render
                      key={`${rowIdx}-expanded`}
                    >
                      <td colSpan={headers.length} className="p-0">
                        <div className="p-3 border-b border-[var(--k-edge)] bg-[var(--k-pane)]">
                          <div className="flex flex-col gap-2">
                            {headers.map((header, cIndex) => {
                              const val = row[cIndex];
                              if (!isComplex(val)) return null;
                              return (
                                <div key={header}>
                                  <MonoLabel className="text-k-meta text-[var(--k-mut)] mb-1 block">
                                    {header}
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
            {pagedRows.length === 0 && (
              <tr>
                <td colSpan={headers.length} className="p-8 text-center text-[var(--k-mut)]">
                  <MonoText>No data found</MonoText>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--k-edge)] shrink-0">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={safePage === 0}
            className="p-1 text-[var(--k-mut)] hover:text-[var(--k-fg)] disabled:opacity-30 transition-colors"
          >
            <ChevronLeft size={16} strokeWidth={1.7} />
          </button>
          <MonoText className="text-k-meta text-[var(--k-mut)] tabular-nums">
            {safePage + 1} / {totalPages} ({sortedRows.length} rows)
          </MonoText>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={safePage >= totalPages - 1}
            className="p-1 text-[var(--k-mut)] hover:text-[var(--k-fg)] disabled:opacity-30 transition-colors"
          >
            <ChevronRight size={16} strokeWidth={1.7} />
          </button>
        </div>
      )}
    </div>
  );
};
