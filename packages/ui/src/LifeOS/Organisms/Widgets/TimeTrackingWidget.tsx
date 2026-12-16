import {
  addPause,
  calculateDurationMinutes,
  formatDuration,
  isRunning,
  parseTimeTracking,
  serializeTimeTracking,
  type TimeTrackingData,
  toggleStartStop,
} from '@kaihuman/formats';
import { Play, Square } from 'lucide-preact';
import { useMemo } from 'preact/hooks';
import { cn } from '../../../utils';
import { Button } from '../../Atoms/Button';
import { Stat } from '../../Atoms/Stat';
import { CompactHero, CompactWidgetLayout } from './CompactWidgetLayout';

export interface TimeTrackingWidgetProps {
  content: string;
  onChange: (newContent: string) => void;
  mode: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED' | 'MOBILE_COLLAPSED';
}

export const TimeTrackingWidget = ({ content, onChange, mode }: TimeTrackingWidgetProps) => {
  const data: TimeTrackingData = useMemo(() => parseTimeTracking(content), [content]);
  const active = isRunning(data);

  // Calculate Today's stats
  const today = new Date().toISOString().split('T')[0];
  const todayEntry = data.entries.find((e) => e.date === today);
  const todayMinutes = todayEntry ? calculateDurationMinutes(todayEntry) : 0;

  // Calculate Current Week Stats (Simulated: sum of last 7 entries for simplicity/demo)
  // Real week logic requires date math, but "Duration of time tracking for current week" requested.
  // We'll just sum all parsed entries for now as "Total Tracked" if date math is overkill,
  // but let's try to filter correctly.
  // Calculate Current Week Stats (Current ISO Week - Start Monday)
  const weekMinutes = useMemo(() => {
    const now = new Date();
    const day = now.getDay() || 7; // Sunday is 7
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(now.getDate() - day + 1);

    // Normalize to YYYY-MM-DD string to match data format
    // Note: toISOString() uses UTC. We need local YYYY-MM-DD.
    // Use the utility/offset trick or simple getters.
    const year = monday.getFullYear();
    const month = String(monday.getMonth() + 1).padStart(2, '0');
    const d = String(monday.getDate()).padStart(2, '0');
    const mondayStr = `${year}-${month}-${d}`;

    return data.entries
      .filter((e) => e.date >= mondayStr)
      .reduce((acc, curr) => acc + calculateDurationMinutes(curr), 0);
  }, [data]);

  const handleStartStop = (e: Event) => {
    e.stopPropagation();
    const newData = toggleStartStop(data);
    onChange(serializeTimeTracking(newData));
  };

  const handlePause = (minutes: number) => (e: Event) => {
    e.stopPropagation();
    const newData = addPause(data, minutes);
    onChange(serializeTimeTracking(newData));
  };

  const runDot = active && (
    <span
      role="img"
      aria-label="Running"
      className="inline-block size-2 shrink-0 rounded-full bg-[var(--k-ok)]"
    />
  );

  const startStop = (size: 'md' | 'sm') => (
    <Button kind="secondary" size={size} onClick={handleStartStop}>
      {active ? (
        <Square size={16} strokeWidth={1.7} fill="currentColor" aria-hidden="true" />
      ) : (
        <Play size={16} strokeWidth={1.7} fill="currentColor" aria-hidden="true" />
      )}
      {active ? 'Stop' : 'Start'}
      {runDot}
    </Button>
  );

  if (mode === 'MOBILE_COLLAPSED') {
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

    return (
      <div className="flex justify-between items-center h-full w-full p-4">
        <div className="flex items-center gap-2">
          <Stat hero value={formatDuration(todayMinutes)} label="Tracked today" />
          {runDot}
        </div>
        <div className="flex flex-col items-end justify-center text-right border-l border-[var(--k-line2)] pl-4 h-full">
          <div className="text-k-row text-[var(--k-fg)]">{timeStr}</div>
          <div className="text-k-meta text-[var(--k-mut)]">{dateStr}</div>
        </div>
      </div>
    );
  }

  if (mode === 'MOBILE_EXPANDED') {
    return (
      <CompactWidgetLayout>
        <CompactHero className="flex-1 justify-center">
          <div className="text-k-meta text-[var(--k-mut)] mb-2">Today</div>
          <div className="text-k-title text-[var(--k-fg)] tabular-nums mb-4">
            {formatDuration(todayMinutes)}
          </div>
          <div className="mb-6">{startStop('md')}</div>
        </CompactHero>

        <div className="grid grid-cols-2 gap-4 border-t border-[var(--k-line2)] pt-4">
          <div className="text-center">
            <Stat value={formatDuration(weekMinutes)} label="This week" />
          </div>
          <div className="text-center">
            <Stat value={active ? 'Running' : 'Paused'} label="Status" />
          </div>
        </div>
      </CompactWidgetLayout>
    );
  }

  const shown = data.entries.slice(0, mode === 'SMALL' ? 5 : undefined);
  const hidden = mode === 'SMALL' ? data.entries.length - shown.length : 0;

  return (
    <div className={cn('flex flex-col w-full', mode === 'SMALL' ? 'h-full' : 'min-h-full')}>
      <div className="flex justify-between items-end mb-4 shrink-0">
        <Stat hero value={formatDuration(todayMinutes)} label="Today" />
        <Stat value={formatDuration(weekMinutes)} label="This week" />
      </div>

      <div
        className={cn(
          'flex-1 min-h-0 border-t border-[var(--k-line2)] pt-2',
          mode === 'SMALL' ? 'overflow-y-auto' : 'overflow-visible',
          // fade the clipped last row instead of covering it with text
          hidden > 0 && '[mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]',
        )}
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr>
              <th className="py-2 text-k-meta text-[var(--k-mut)] font-normal border-b border-[var(--k-line2)]">
                Date
              </th>
              <th className="py-2 text-k-meta text-[var(--k-mut)] font-normal border-b border-[var(--k-line2)] text-right">
                Hours
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => (
              <tr key={entry.date} className="hover:bg-[var(--k-paper2)]">
                <td className="py-2 text-k-time tabular-nums text-[var(--k-fg2)]">
                  {entry.date === today ? 'Today' : entry.date}
                </td>
                <td className="py-2 text-k-time tabular-nums text-right text-[var(--k-fg)]">
                  {formatDuration(calculateDurationMinutes(entry))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hidden > 0 && (
        <div className="pt-1 text-k-meta shrink-0 text-[var(--k-mut)]">+ {hidden} more</div>
      )}

      {/* Pinned footer: controls stay visible however long the history is */}
      <div className="flex flex-wrap items-center gap-2 pt-3 shrink-0">
        {startStop('sm')}
        <span className="flex gap-1 ml-auto">
          {[15, 30, 60].map((min) => (
            <Button
              key={min}
              kind="ghost"
              size="sm"
              onClick={handlePause(min)}
              disabled={todayMinutes < min}
              aria-label={`Add ${min} minute pause`}
              title={`Add ${min}m pause`}
            >
              {min}m
            </Button>
          ))}
        </span>
      </div>
    </div>
  );
};
