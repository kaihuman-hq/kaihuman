import { githubFileStore } from '@kaihuman/core';
import {
  type Milestone,
  parseTodos,
  STATUS_LABELS,
  type TodoData,
  type TodoItem,
  type TodoStatus,
} from '@kaihuman/formats';
import { ArrowLeft } from 'lucide-preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button } from '../Atoms/Button';
import { Card } from '../Atoms/Card';
import { PageHeader, SectionHead } from '../Atoms/PageHeader';
import { Segmented } from '../Atoms/Segmented';
import { Stat } from '../Atoms/Stat';
import { MonoText } from '../Atoms/Typography';
import { DonutChart } from '../Charts/DonutChart';
import { StackedBarChart, type StackedBarData } from '../Charts/StackedBarChart';
import { usePersistedScope, withBusinessFiles } from '../scope-files';

// ─── Constants ────────────────────────────────────────────────────────────────

// Neutral ladder: done is the strongest ink, in progress and backlog step down the ring tokens.
const STATUS_COLORS: Record<TodoStatus, string> = {
  done: 'var(--k-fg)',
  'in-progress': 'var(--k-ring-mid)',
  backlog: 'var(--k-ring-lo)',
  rejected: 'var(--k-line2)',
};

const CHART_COLORS = {
  accent: 'var(--k-fg)',
  muted: 'var(--k-mut)',
  border: 'var(--k-line2)',
  bg: 'var(--k-card)',
};

type TimeFrame = 'ALL' | '4W' | '13W' | '52W';
const TIME_FRAME_LABELS: Record<TimeFrame, string> = {
  ALL: 'All',
  '4W': '4 weeks',
  '13W': 'Quarter',
  '52W': 'Year',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getCutoff(tf: TimeFrame): Date | null {
  if (tf === 'ALL') return null;
  const days = tf === '4W' ? 28 : tf === '13W' ? 91 : 365;
  return new Date(Date.now() - days * 86400000);
}

function getWeekLabel(d: Date): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getWeeksBetween(start: Date, end: Date): string[] {
  const weeks: string[] = [];
  const cur = new Date(start);
  const day = cur.getDay() || 7;
  cur.setDate(cur.getDate() - day + 1); // snap to Monday
  const endMs = end.getTime();
  while (cur.getTime() <= endMs) {
    weeks.push(getWeekLabel(cur));
    cur.setDate(cur.getDate() + 7);
  }
  return weeks;
}

// ─── useResizeObserver ────────────────────────────────────────────────────────

const useResizeObserver = (ref: { current: Element | null }) => {
  const [dims, setDims] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const obs = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setDims({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [ref]);
  return dims;
};

// ─── Panels ───────────────────────────────────────────────────────────────────

const StatCard = ({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) => (
  <Card class="min-w-0 gap-1">
    <Stat hero value={String(value)} label={label} />
    {sub && <p className="text-k-meta text-[var(--k-mut)]">{sub}</p>}
  </Card>
);

const SectionPanel = ({
  title,
  children,
  className,
}: {
  title: string;
  children: any;
  className?: string;
}) => (
  <Card class={className}>
    <SectionHead title={title} />
    <div className="min-h-0 flex-1">{children}</div>
  </Card>
);

// ─── TodoAnalytics ────────────────────────────────────────────────────────────

export interface TodoAnalyticsProps {
  onNavigateBack?: () => void;
}

interface FlatItem extends TodoItem {
  source: string;
}

interface FlatMilestone extends Milestone {
  source: string;
}

export const TodoAnalytics = ({ onNavigateBack }: TodoAnalyticsProps) => {
  const openFiles = githubFileStore.openFiles.value;
  const tree = githubFileStore.tree.value;
  const [timeFrame, setTimeFrame] = useState<TimeFrame>('13W');
  const [scope, setScope] = usePersistedScope('analytics');

  // Load tree if empty (direct navigation)
  useEffect(() => {
    if (githubFileStore.tree.peek().length === 0) {
      githubFileStore.loadTree();
    }
  }, []);

  const todoFilePaths = useMemo(
    () =>
      withBusinessFiles(
        (tree ?? []).filter((t) => t.path.endsWith('.todos.md')).map((t) => t.path),
        tree ?? [],
        '.todos.md',
        scope,
      ),
    [tree, scope],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: tree is a trigger, not a read: a new remote sha must re-run the freshness check
  useEffect(() => {
    for (const path of todoFilePaths) {
      githubFileStore.ensureFresh(path);
    }
  }, [todoFilePaths, tree]);

  const parsedFiles = useMemo<{ path: string; data: TodoData }[]>(
    () =>
      todoFilePaths
        .filter((p) => openFiles[p]?.content !== undefined)
        .map((p) => ({ path: p, data: parseTodos(openFiles[p]?.content ?? '') })),
    [todoFilePaths, openFiles],
  );

  // Flat list of all items + milestones
  const allItems = useMemo<FlatItem[]>(() => {
    const result: FlatItem[] = [];
    for (const { path, data } of parsedFiles) {
      for (const item of data.items) {
        result.push({ ...item, source: path });
      }
    }
    return result;
  }, [parsedFiles]);

  const allMilestones = useMemo<FlatMilestone[]>(() => {
    const seen = new Set<string>();
    const result: FlatMilestone[] = [];
    for (const { path, data } of parsedFiles) {
      for (const m of data.milestones) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          result.push({ ...m, source: path });
        }
      }
    }
    return result.sort((a, b) => ((a.dueDate ?? '') < (b.dueDate ?? '') ? -1 : 1));
  }, [parsedFiles]);

  // ── Summary stats ─────────────────────────────────────────────────────────

  const summaryStats = useMemo(() => {
    const byStatus: Record<TodoStatus, number> = {
      backlog: 0,
      'in-progress': 0,
      done: 0,
      rejected: 0,
    };
    for (const item of allItems) byStatus[item.status]++;
    const total = allItems.length;
    const closed = byStatus.done + byStatus.rejected;
    const completionRate = closed > 0 ? Math.round((byStatus.done / closed) * 100) : null;
    const withTimestamp = allItems.filter((i) => i.createdAt || i.updatedAt).length;
    return { total, byStatus, completionRate, withTimestamp };
  }, [allItems]);

  // ── Tag counts ────────────────────────────────────────────────────────────

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allItems) {
      for (const tag of item.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([tag, count]) => ({ tag, count }));
  }, [allItems]);

  // ── Timeline: todos by state on timeline (created-week buckets) ───────────

  const timelineData = useMemo<StackedBarData[]>(() => {
    const cutoff = getCutoff(timeFrame);
    const itemsWithDate: FlatItem[] = [];
    for (const item of allItems) {
      const createdAt = item.createdAt;
      if (!createdAt) continue;
      const d = new Date(createdAt);
      if (cutoff && d < cutoff) continue;
      itemsWithDate.push(item);
    }
    if (itemsWithDate.length === 0) return [];

    const timestamps = itemsWithDate.map((i) => new Date(i.createdAt as string).getTime());
    const minDate = new Date(Math.min(...timestamps));
    const maxDate = new Date(Math.max(...timestamps));
    const weeks = getWeeksBetween(minDate, maxDate);

    const buckets = new Map<string, Record<TodoStatus, number>>();
    for (const w of weeks) {
      buckets.set(w, { backlog: 0, 'in-progress': 0, done: 0, rejected: 0 });
    }
    for (const item of itemsWithDate) {
      const w = getWeekLabel(new Date(item.createdAt as string));
      const b = buckets.get(w);
      if (b) b[item.status]++;
    }

    return weeks.map((w) => {
      const b = buckets.get(w) ?? { backlog: 0, 'in-progress': 0, done: 0, rejected: 0 };
      return {
        label: w.slice(5), // "W01" short form
        segments: [
          { label: STATUS_LABELS.backlog, value: b.backlog, color: STATUS_COLORS.backlog },
          {
            label: STATUS_LABELS['in-progress'],
            value: b['in-progress'],
            color: STATUS_COLORS['in-progress'],
          },
          { label: STATUS_LABELS.done, value: b.done, color: STATUS_COLORS.done },
          { label: STATUS_LABELS.rejected, value: b.rejected, color: STATUS_COLORS.rejected },
        ],
      };
    });
  }, [allItems, timeFrame]);

  // ── Velocity: done items per week ─────────────────────────────────────────

  const velocityData = useMemo<{ label: string; count: number }[]>(() => {
    const cutoff = getCutoff(timeFrame);
    const doneItems: FlatItem[] = [];
    for (const item of allItems) {
      if (item.status !== 'done') continue;
      const updatedAt = item.updatedAt;
      if (!updatedAt) continue;
      const d = new Date(updatedAt);
      if (cutoff && d < cutoff) continue;
      doneItems.push(item);
    }
    if (doneItems.length === 0) return [];

    const timestamps = doneItems.map((i) => i.updatedAt as number);
    const minDate = new Date(Math.min(...timestamps));
    const maxDate = new Date(Math.max(...timestamps));
    const weeks = getWeeksBetween(minDate, maxDate);

    const counts = new Map<string, number>();
    for (const w of weeks) counts.set(w, 0);
    for (const item of doneItems) {
      const w = getWeekLabel(new Date(item.updatedAt as number));
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    return weeks.map((w) => ({ label: w.slice(5), count: counts.get(w) ?? 0 }));
  }, [allItems, timeFrame]);

  // ── Milestone progress ────────────────────────────────────────────────────

  const milestoneProgress = useMemo(() => {
    return allMilestones.map((ms) => {
      const items = allItems.filter((i) => i.milestoneId === ms.id);
      const byStatus: Record<TodoStatus, number> = {
        backlog: 0,
        'in-progress': 0,
        done: 0,
        rejected: 0,
      };
      for (const i of items) byStatus[i.status]++;
      const total = items.length;
      const donePct = total > 0 ? Math.round((byStatus.done / total) * 100) : 0;
      return { ms, byStatus, total, donePct };
    });
  }, [allMilestones, allItems]);

  // ── Refs for responsive charts ────────────────────────────────────────────

  const timelineRef = useRef<HTMLDivElement>(null);
  const timelineDims = useResizeObserver(timelineRef);

  const velocityRef = useRef<HTMLDivElement>(null);
  const velocityDims = useResizeObserver(velocityRef);

  const isLoading = todoFilePaths.some((p) => !openFiles[p]);

  // ── Velocity inline SVG bar chart ─────────────────────────────────────────

  const VelocityChart = () => {
    const [hovered, setHovered] = useState<number | null>(null);
    const { width, height } = velocityDims;
    if (!width || !height || velocityData.length === 0) return null;

    const padding = { top: 10, right: 10, bottom: 24, left: 28 };
    const cw = width - padding.left - padding.right;
    const ch = height - padding.top - padding.bottom;
    const maxVal = Math.max(...velocityData.map((d) => d.count), 1);
    const step = cw / velocityData.length;
    const bw = Math.max(step * 0.7, 2);
    const getX = (i: number) => padding.left + i * step + (step - bw) / 2;
    const getY = (v: number) => padding.top + ch - (v / maxVal) * ch;
    const getH = (v: number) => (v / maxVal) * ch;
    const labelStep = Math.max(Math.ceil(velocityData.length / 8), 1);

    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: chart mouse tracking
      <div className="relative w-full h-full" onMouseLeave={() => setHovered(null)}>
        <svg
          width={width}
          height={height}
          role="img"
          aria-label="Completion velocity bar chart"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left - padding.left;
            const idx = Math.floor(x / step);
            setHovered(idx >= 0 && idx < velocityData.length ? idx : null);
          }}
        >
          {[0, 1, 2, 3].map((i) => {
            const y = padding.top + (ch / 3) * i;
            return (
              <line
                key={`grid-${i}`}
                x1={padding.left}
                y1={y}
                x2={width - padding.right}
                y2={y}
                stroke={CHART_COLORS.border}
                strokeOpacity={0.5}
                strokeDasharray="3 3"
              />
            );
          })}
          {velocityData.map((d, i) => (
            <rect
              key={d.label}
              x={getX(i)}
              y={getY(d.count)}
              width={bw}
              height={getH(d.count)}
              fill={CHART_COLORS.accent}
              opacity={hovered === null || hovered === i ? 1 : 0.4}
            />
          ))}
          {velocityData.map((d, i) => {
            if (i % labelStep !== 0 && i !== velocityData.length - 1) return null;
            return (
              <text
                key={d.label}
                x={getX(i) + bw / 2}
                y={height - 6}
                textAnchor="middle"
                fill={CHART_COLORS.muted}
                fontSize="12"
              >
                {d.label}
              </text>
            );
          })}
        </svg>
        {hovered !== null && velocityData[hovered] && (
          <div
            className="pointer-events-none absolute z-10 rounded-xl border border-[var(--k-edge)] bg-[var(--k-card)] px-3 py-2 shadow-[var(--k-lift-2)]"
            style={{ left: getX(hovered) + bw + 6, top: padding.top }}
          >
            <p className="text-k-meta text-[var(--k-mut)]">{velocityData[hovered].label}</p>
            <p className="text-k-meta text-[var(--k-fg)]">{velocityData[hovered].count} done</p>
          </div>
        )}
      </div>
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full w-full max-w-[1280px] flex-col overflow-hidden px-4 pt-4 md:px-6 md:pt-6 min-[1280px]:px-10 min-[1280px]:pt-10">
      <PageHeader
        title="Analytics"
        eyebrow="Tasks"
        actions={
          onNavigateBack && (
            <Button kind="ghost" onClick={onNavigateBack}>
              <ArrowLeft size={16} />
              Back
            </Button>
          )
        }
      />

      <div className="mb-4 flex shrink-0 flex-wrap items-center gap-2">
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
        <Segmented
          label="Time frame"
          value={timeFrame}
          onChange={setTimeFrame}
          options={(Object.keys(TIME_FRAME_LABELS) as TimeFrame[]).map((tf) => ({
            value: tf,
            label: TIME_FRAME_LABELS[tf],
          }))}
        />
        <span className="text-k-meta text-[var(--k-mut)]">
          {todoFilePaths.length} file{todoFilePaths.length !== 1 ? 's' : ''} · {allItems.length}{' '}
          tasks
        </span>
      </div>

      {/* Body */}
      {isLoading && todoFilePaths.length > 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <MonoText className="text-[var(--k-mut)]">Loading todo files…</MonoText>
        </div>
      ) : todoFilePaths.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <MonoText className="text-[var(--k-mut)]">
            No .todos.md files found in this repository.
          </MonoText>
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-8">
          {/* ── Row 1: Stat Cards ── */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <StatCard label="Total tasks" value={summaryStats.total} />
            <StatCard label="Backlog" value={summaryStats.byStatus.backlog} />
            <StatCard label="In progress" value={summaryStats.byStatus['in-progress']} />
            <StatCard label="Done" value={summaryStats.byStatus.done} />
            <StatCard
              label="Completion rate"
              value={summaryStats.completionRate !== null ? `${summaryStats.completionRate}%` : '—'}
              sub="of closed tasks"
            />
          </div>

          {/* ── Row 2: Donut + Tags ── */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SectionPanel title="Status distribution">
              <div className="flex items-center gap-6">
                <DonutChart
                  segments={[
                    {
                      label: STATUS_LABELS.backlog,
                      value: summaryStats.byStatus.backlog,
                      color: STATUS_COLORS.backlog,
                    },
                    {
                      label: STATUS_LABELS['in-progress'],
                      value: summaryStats.byStatus['in-progress'],
                      color: STATUS_COLORS['in-progress'],
                    },
                    {
                      label: STATUS_LABELS.done,
                      value: summaryStats.byStatus.done,
                      color: STATUS_COLORS.done,
                    },
                    {
                      label: STATUS_LABELS.rejected,
                      value: summaryStats.byStatus.rejected,
                      color: STATUS_COLORS.rejected,
                    },
                  ]}
                  size={140}
                  thickness={28}
                  centerValue={String(summaryStats.total)}
                  centerLabel="tasks"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {(['backlog', 'in-progress', 'done', 'rejected'] as TodoStatus[]).map((s) => (
                    <div key={s} className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: STATUS_COLORS[s] }}
                      />
                      <span className="text-k-body text-[var(--k-fg2)]">{STATUS_LABELS[s]}</span>
                      <span className="ml-auto pl-4 text-k-body tabular-nums text-[var(--k-mut)]">
                        {summaryStats.byStatus[s]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </SectionPanel>

            <SectionPanel title="Top tags">
              {tagCounts.length === 0 ? (
                <p className="text-k-body text-[var(--k-mut)]">No tags found.</p>
              ) : (
                <div className="space-y-1.5">
                  {(() => {
                    const maxCount = tagCounts[0]?.count ?? 1;
                    return tagCounts.map(({ tag, count }) => (
                      <div key={tag} className="flex items-center gap-3">
                        <span className="w-24 shrink-0 truncate text-k-meta text-[var(--k-mut)]">
                          #{tag}
                        </span>
                        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[var(--k-pane)]">
                          <div
                            className="h-full rounded-full bg-[var(--k-ring-mid)] transition-all"
                            style={{ width: `${(count / maxCount) * 100}%` }}
                          />
                        </div>
                        <span className="w-6 shrink-0 text-right text-k-meta tabular-nums text-[var(--k-mut)]">
                          {count}
                        </span>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </SectionPanel>
          </div>

          {/* ── Row 3: Timeline (stacked bar) ── */}
          <SectionPanel title="Todos by state on timeline" className="h-72">
            {timelineData.length === 0 ? (
              <div className="flex h-full items-center justify-center">
                <p className="text-k-body text-[var(--k-mut)]">
                  {summaryStats.withTimestamp === 0
                    ? 'No creation dates available. Tasks added in legacy format lack timestamps.'
                    : 'No data for selected time frame.'}
                </p>
              </div>
            ) : (
              <div className="h-full w-full" ref={timelineRef}>
                <StackedBarChart
                  data={timelineData}
                  width={timelineDims.width}
                  height={timelineDims.height}
                  colors={CHART_COLORS}
                />
              </div>
            )}
          </SectionPanel>

          {/* Timeline legend */}
          {timelineData.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 px-1">
              {(['backlog', 'in-progress', 'done', 'rejected'] as TodoStatus[]).map((s) => (
                <div key={s} className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{ background: STATUS_COLORS[s] }}
                  />
                  <span className="text-k-meta text-[var(--k-mut)]">{STATUS_LABELS[s]}</span>
                </div>
              ))}
              <span className="ml-auto text-k-meta text-[var(--k-mut)]">
                grouped by creation week · current status
              </span>
            </div>
          )}

          {/* ── Row 4: Velocity + Milestone Progress ── */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SectionPanel title="Completion velocity (done per week)" className="h-60">
              {velocityData.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <p className="text-k-body text-[var(--k-mut)]">
                    No completion data for this time frame.
                  </p>
                </div>
              ) : (
                <div className="h-full w-full" ref={velocityRef}>
                  <VelocityChart />
                </div>
              )}
            </SectionPanel>

            <SectionPanel title="Milestone progress" className="h-60">
              {milestoneProgress.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <p className="text-k-body text-[var(--k-mut)]">No milestones.</p>
                </div>
              ) : (
                <div className="max-h-full space-y-3 overflow-y-auto">
                  {milestoneProgress.map(({ ms, byStatus, total, donePct }) => (
                    <div key={ms.id} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-k-body text-[var(--k-fg)]">!{ms.id}</span>
                          {ms.dueDate && (
                            <span className="shrink-0 text-k-meta text-[var(--k-mut)]">
                              {ms.dueDate}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 pl-2 text-k-meta tabular-nums text-[var(--k-mut)]">
                          {byStatus.done}/{total}
                        </span>
                      </div>
                      {/* Stacked progress bar */}
                      <div className="flex h-2 overflow-hidden rounded-full bg-[var(--k-pane)]">
                        {total > 0 &&
                          (['done', 'in-progress', 'backlog', 'rejected'] as TodoStatus[]).map(
                            (s) => {
                              const pct = (byStatus[s] / total) * 100;
                              if (pct === 0) return null;
                              return (
                                <div
                                  key={s}
                                  style={{
                                    width: `${pct}%`,
                                    background: STATUS_COLORS[s],
                                  }}
                                  title={`${STATUS_LABELS[s]}: ${byStatus[s]}`}
                                />
                              );
                            },
                          )}
                      </div>
                      <p className="text-k-meta text-[var(--k-mut)]">
                        {donePct}% done ·{' '}
                        {byStatus['in-progress'] > 0
                          ? `${byStatus['in-progress']} in progress · `
                          : ''}
                        {byStatus.backlog} backlog
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </SectionPanel>
          </div>
        </div>
      )}
    </div>
  );
};
