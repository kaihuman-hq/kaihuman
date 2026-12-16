import { addActionLogEntry, parseActionLog } from '@kaihuman/formats';
import { useMemo, useState } from 'preact/hooks';
import { cn } from '../../../utils';
import { Chip, hueOf } from '../../Atoms/Chip';
import { Segmented } from '../../Atoms/Segmented';
import { Stat } from '../../Atoms/Stat';
import { MonoHeader, MonoLabel, MonoText } from '../../Atoms/Typography';
import { ActionLogAddForm } from './ActionLogAddForm';
import { CompactWidgetLayout } from './CompactWidgetLayout';

export interface ActionLogWidgetProps {
  content: string;
  mode: 'SMALL' | 'FOCUS' | 'ADD' | 'MOBILE_EXPANDED' | 'MOBILE_COLLAPSED';
  onChange?: (newContent: string) => void;
}

export const ActionLogWidget = ({ content, mode, onChange }: ActionLogWidgetProps) => {
  const [focusView, setFocusView] = useState<'log' | 'report'>('log');
  const [search, setSearch] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [showAllTags, setShowAllTags] = useState(false);

  const data = useMemo(() => parseActionLog(content), [content]);

  const sortedEntries = useMemo(
    () => [...data.entries].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [data.entries],
  );

  const totalCount = data.entries.length;

  const stats = useMemo(() => {
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    let lastWeek = 0;
    let lastMonth = 0;
    for (const e of data.entries) {
      const d = new Date(e.timestamp);
      if (d >= oneWeekAgo) lastWeek++;
      if (d >= oneMonthAgo) lastMonth++;
    }
    return { lastWeek, lastMonth };
  }, [data.entries]);

  // All unique tags with occurrence counts, sorted by frequency
  const allTags = useMemo(() => {
    const tagCount = new Map<string, number>();
    for (const e of sortedEntries) {
      for (const t of e.tags) {
        tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
      }
    }
    return [...tagCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }));
  }, [sortedEntries]);

  // Filtered entries — always operates on the full dataset
  const filteredEntries = useMemo(() => {
    let result = sortedEntries;
    if (activeTag) result = result.filter((e) => e.tags.includes(activeTag));
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (e) =>
          e.description.toLowerCase().includes(q) ||
          e.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return result;
  }, [sortedEntries, activeTag, search]);

  // Unfiltered: show 20 most recent. Filtered: show all matches.
  const focusDisplayEntries = useMemo(() => {
    const isFiltered = !!activeTag || !!search.trim();
    return isFiltered ? filteredEntries : filteredEntries.slice(0, 20);
  }, [filteredEntries, activeTag, search]);

  // Report data
  const report = useMemo(() => {
    const byYear = new Map<string, number>();
    const byMonth = new Map<string, number>();
    const byWeek = new Map<string, number>();

    for (const e of sortedEntries) {
      const d = new Date(e.timestamp);
      const year = String(d.getFullYear());
      const month = `${year}-${String(d.getMonth() + 1).padStart(2, '0')}`;

      // ISO week key
      const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
      const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
      const week = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
      const weekKey = `${tmp.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;

      byYear.set(year, (byYear.get(year) ?? 0) + 1);
      byMonth.set(month, (byMonth.get(month) ?? 0) + 1);
      byWeek.set(weekKey, (byWeek.get(weekKey) ?? 0) + 1);
    }

    return {
      byYear: [...byYear.entries()].sort((a, b) => b[0].localeCompare(a[0])),
      byMonth: [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12),
      byWeek: [...byWeek.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 8),
    };
  }, [sortedEntries]);

  const handleAdd = (desc: string, tags: string[]) => {
    onChange?.(addActionLogEntry(content, { description: desc, tags }));
  };

  if (mode === 'ADD') {
    return (
      <div className="w-full min-h-full p-4">
        <ActionLogAddForm onAdd={handleAdd} />
      </div>
    );
  }

  if (mode === 'MOBILE_COLLAPSED') {
    const todayStr = new Date().toISOString().split('T')[0] || '';
    const todayCount = data.entries.filter((e) => e.timestamp?.startsWith(todayStr)).length;
    return (
      <div className="flex flex-col items-center justify-center h-full w-full p-4 text-center">
        <MonoHeader className="text-k-title tabular-nums text-[var(--k-fg)] mb-1">
          {todayCount}
        </MonoHeader>
        <MonoText className="text-k-meta text-[var(--k-mut)]">Actions today</MonoText>
      </div>
    );
  }

  if (mode === 'MOBILE_EXPANDED') {
    const recentLogs = sortedEntries.slice(0, 3);
    return (
      <CompactWidgetLayout>
        <div className="shrink-0 mb-4">
          <MonoHeader className="text-k-meta text-[var(--k-mut)] mb-2">Quick log</MonoHeader>
          <div className="border border-[var(--k-line)] rounded-md overflow-hidden bg-[var(--k-card)]">
            <ActionLogAddForm onAdd={handleAdd} />
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[var(--k-card)] pointer-events-none z-10 opactiy-50" />
          <div className="flex flex-col gap-3 opacity-60">
            <MonoHeader className="text-k-meta text-[var(--k-mut)]">Recent</MonoHeader>
            {recentLogs.map((entry) => (
              <div
                key={entry.timestamp}
                className="flex gap-2 text-k-body border-l-2 border-[var(--k-line)] pl-3"
              >
                <span className="text-[var(--k-mut)] text-k-time tabular-nums whitespace-nowrap">
                  {entry.timestamp.split(' ')[1]?.slice(0, 5)}
                </span>
                <span className="truncate">{entry.description}</span>
              </div>
            ))}
          </div>
        </div>
      </CompactWidgetLayout>
    );
  }

  if (mode === 'SMALL') {
    return (
      <div className="w-full flex flex-col relative h-full">
        <div className="flex justify-end mb-3 shrink-0">
          <span className="text-k-meta text-[var(--k-mut)]">
            {totalCount} item{totalCount !== 1 ? 's' : ''}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-4 mb-3 pb-3 border-b border-[var(--k-line)] shrink-0">
          <Stat value={String(stats.lastWeek)} label="Week" />
          <Stat value={String(stats.lastMonth)} label="Month" />
          <Stat value={String(totalCount)} label="Total" />
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]">
          <div className="flex flex-col">
            {sortedEntries.slice(0, 10).map((entry) => (
              <div
                key={entry.timestamp}
                className="flex flex-col gap-0.5 rounded-[14px] px-1 py-2 border-b border-[var(--k-line)] last:border-0"
              >
                <span className="text-k-time tabular-nums text-[var(--k-mut)] whitespace-nowrap">
                  {entry.timestamp}
                </span>
                <span className="text-k-body text-[var(--k-fg)] break-words whitespace-pre-wrap">
                  {entry.description}
                </span>
              </div>
            ))}
            {sortedEntries.length === 0 && (
              <div className="text-[var(--k-mut)] text-k-meta text-center mt-4">
                No actions logged yet.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── FOCUS mode ──────────────────────────────────────────────────────────────

  const isFiltered = !!activeTag || !!search.trim();

  const maxYearCount = report.byYear.reduce((m, [, c]) => Math.max(m, c), 1);
  const maxMonthCount = report.byMonth.reduce((m, [, c]) => Math.max(m, c), 1);
  const maxWeekCount = report.byWeek.reduce((m, [, c]) => Math.max(m, c), 1);

  return (
    <div className="w-full flex flex-col gap-4 p-6 min-h-full overflow-y-auto custom-scrollbar">
      <Segmented
        label="Action log view"
        options={[
          { value: 'log', label: 'Log' },
          { value: 'report', label: 'Report' },
        ]}
        value={focusView}
        onChange={setFocusView}
      />

      {focusView === 'log' && (
        <>
          {/* Search */}
          <input
            type="text"
            value={search}
            onInput={(e) => setSearch(e.currentTarget.value)}
            placeholder="Search entries..."
            className="w-full h-10 rounded-full bg-[var(--k-pane)] border border-transparent focus:border-[var(--k-fg2)] px-4 text-k-body text-[var(--k-fg)] focus:outline-none placeholder:text-[var(--k-mut)]"
          />

          {/* Tag badges */}
          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(showAllTags ? allTags : allTags.slice(0, 10)).map(({ tag, count }) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                  className={cn(
                    'text-k-chip h-6 rounded-full px-2.5 border transition-colors',
                    activeTag === tag
                      ? 'border-[var(--k-fg2)] text-[var(--k-fg2)] bg-[var(--k-pane)]'
                      : 'border-[var(--k-line)] text-[var(--k-mut)] hover:border-[var(--k-fg)] hover:text-[var(--k-fg)]',
                  )}
                >
                  #{tag}
                  <span className="ml-1 opacity-60">{count}</span>
                </button>
              ))}
              {allTags.length > 10 && (
                <button
                  type="button"
                  onClick={() => setShowAllTags((v) => !v)}
                  className="text-k-chip h-6 rounded-full px-2.5 border border-dashed border-[var(--k-line)] text-[var(--k-mut)] hover:text-[var(--k-fg)] hover:border-[var(--k-fg)] transition-colors"
                >
                  {showAllTags ? 'Show less' : `+${allTags.length - 10} more`}
                </button>
              )}
            </div>
          )}

          {/* Entry list */}
          <div className="flex flex-col gap-3">
            {focusDisplayEntries.map((entry) => (
              <div
                key={entry.timestamp}
                className="flex flex-col gap-1 border-b border-[var(--k-line)] pb-3 last:border-0 last:pb-0"
              >
                <MonoText className="text-k-time tabular-nums text-[var(--k-mut)] whitespace-nowrap">
                  {entry.timestamp}
                </MonoText>
                <MonoText className="text-k-body text-[var(--k-fg)] break-words whitespace-pre-wrap">
                  {entry.description}
                </MonoText>
                {entry.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {entry.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setActiveTag(activeTag === t ? null : t)}
                        className="rounded-full"
                      >
                        <Chip kind="label" hue={hueOf(t)}>
                          #{t}
                        </Chip>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {focusDisplayEntries.length === 0 && (
              <div className="text-[var(--k-mut)] text-k-meta text-center py-8">
                {isFiltered ? 'No entries match the current filter.' : 'No actions logged yet.'}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="pt-2 border-t border-[var(--k-line)] flex justify-between text-k-meta text-[var(--k-mut)]">
            <span>
              {isFiltered
                ? `${focusDisplayEntries.length} of ${totalCount} entries`
                : `${focusDisplayEntries.length} most recent · ${totalCount} total`}
            </span>
            <div className="flex gap-3">
              <span>week {stats.lastWeek}</span>
              <span>month {stats.lastMonth}</span>
            </div>
          </div>
        </>
      )}

      {focusView === 'report' && (
        <div className="flex flex-col gap-6">
          {/* Summary tiles */}
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ['Total', totalCount],
                ['Last 7 days', stats.lastWeek],
                ['Last 30 days', stats.lastMonth],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-[14px] bg-[var(--k-pane)] p-4">
                <Stat value={String(value)} label={label} hero />
              </div>
            ))}
          </div>

          {/* Per year */}
          {report.byYear.length > 0 && (
            <div>
              <MonoLabel className="text-k-meta block mb-2">Per year</MonoLabel>
              <div className="flex flex-col gap-1.5">
                {report.byYear.map(([year, count]) => (
                  <div key={year} className="flex items-center gap-3 text-k-meta ">
                    <span className="text-[var(--k-mut)] w-12 shrink-0">{year}</span>
                    <div className="flex-1 h-2 rounded-full bg-[var(--k-paper2)] relative overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-[var(--k-fg2)]"
                        style={{ width: `${(count / maxYearCount) * 100}%` }}
                      />
                    </div>
                    <span className="text-[var(--k-fg)] w-8 text-right shrink-0">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Per month (last 12) */}
          {report.byMonth.length > 0 && (
            <div>
              <MonoLabel className="text-k-meta block mb-2">Per month (last 12)</MonoLabel>
              <div className="flex flex-col gap-1.5">
                {report.byMonth.map(([month, count]) => (
                  <div key={month} className="flex items-center gap-3 text-k-meta ">
                    <span className="text-[var(--k-mut)] w-16 shrink-0">{month}</span>
                    <div className="flex-1 h-2 rounded-full bg-[var(--k-paper2)] relative overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-[var(--k-fg2)]"
                        style={{ width: `${(count / maxMonthCount) * 100}%` }}
                      />
                    </div>
                    <span className="text-[var(--k-fg)] w-8 text-right shrink-0">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Per week (last 8) */}
          {report.byWeek.length > 0 && (
            <div>
              <MonoLabel className="text-k-meta block mb-2">Per week (last 8)</MonoLabel>
              <div className="flex flex-col gap-1.5">
                {report.byWeek.map(([weekKey, count]) => {
                  const parts = weekKey.split('-W');
                  const label = `W${parseInt(parts[1] ?? '0', 10)}/${parts[0] ?? ''}`;
                  return (
                    <div key={weekKey} className="flex items-center gap-3 text-k-meta ">
                      <span className="text-[var(--k-mut)] w-16 shrink-0">{label}</span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--k-paper2)] relative overflow-hidden">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-[var(--k-fg2)]"
                          style={{ width: `${(count / maxWeekCount) * 100}%` }}
                        />
                      </div>
                      <span className="text-[var(--k-fg)] w-8 text-right shrink-0">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tags */}
          {allTags.length > 0 && (
            <div>
              <MonoLabel className="text-k-meta block mb-2">Tags ({allTags.length})</MonoLabel>
              <div className="flex flex-wrap gap-2">
                {allTags.map(({ tag, count }) => (
                  <div
                    key={tag}
                    className="flex items-center gap-1.5 rounded-full border border-[var(--k-line)] px-2.5 py-1 text-k-chip"
                  >
                    <span className="text-[var(--k-fg)]">#{tag}</span>
                    <span className="text-[var(--k-mut)]">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {totalCount === 0 && (
            <div className="text-[var(--k-mut)] text-k-meta text-center py-8">
              No actions logged yet.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
