import { Logger } from '@kaihuman/core';
import { calculateStats, checkIn, isCheckedIn, parseHabitData } from '@kaihuman/formats';
import { CheckCircle, Flame } from 'lucide-preact';
import { useMemo } from 'preact/hooks';
import { cn } from '../../../utils';
import { Button } from '../../Atoms/Button';
import { Stat } from '../../Atoms/Stat';
import { CompactHero, CompactWidgetLayout } from './CompactWidgetLayout';

const logger = new Logger('HabitTrackerWidget');

interface HabitTrackerWidgetProps {
  content: string;
  mode: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED' | 'MOBILE_COLLAPSED';
  onChange?: (newContent: string) => void;
}

const formatDaysHumanReadable = (totalDays: number) => {
  if (totalDays < 30) return '';
  const years = Math.floor(totalDays / 365);
  let remainingDays = totalDays % 365;
  const months = Math.floor(remainingDays / 30);
  remainingDays = remainingDays % 30;

  const parts = [];
  if (years > 0) parts.push(`${years} year${years !== 1 ? 's' : ''}`);
  if (months > 0) parts.push(`${months} month${months !== 1 ? 's' : ''}`);
  if (remainingDays > 0) parts.push(`${remainingDays} day${remainingDays !== 1 ? 's' : ''}`);

  if (parts.length === 0) return '';
  return `(${parts.join(', ')})`;
};

export const HabitTrackerWidget = ({ content, mode, onChange }: HabitTrackerWidgetProps) => {
  const data = useMemo(() => parseHabitData(content), [content]);
  const stats = useMemo(() => calculateStats(data), [data]);

  // Calculations for the graph (last ~5 months or filling the view)
  // For small view, we probably want a fixed number of weeks, e.g., 20 weeks (~5 months) or just fill available space.
  // GitHub shows a whole year usually, but for a widget, maybe less.
  // Let's aim for ~16 weeks (4 months) for now to ensure it fits well.
  const weeksToShow = 20;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Calculate start date (Sunday of the week 'weeksToShow' ago)
  const endDate = today;
  const _endDayOfWeek = endDate.getDay(); // 0 (Sun) - 6 (Sat)

  // We want the last column to include today.
  // We generate weeks back from today's week.

  const toLocDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const matrix = useMemo(() => {
    const params: { date: Date; status: boolean; isToday: boolean }[][] = [];

    // Start from the Sunday of the current week (or future if we want full week)
    // Actually typically GitHub graph ends at today or end of this week.
    // Let's make the last column the current week.

    const currentWeekStart = new Date(today);
    currentWeekStart.setDate(today.getDate() - today.getDay()); // Go back to Sunday

    for (let w = 0; w < weeksToShow; w++) {
      const weekData: { date: Date; status: boolean; isToday: boolean }[] = [];
      const weekStart = new Date(currentWeekStart);
      weekStart.setDate(weekStart.getDate() - (weeksToShow - 1 - w) * 7);

      for (let d = 0; d < 7; d++) {
        const dayDate = new Date(weekStart);
        dayDate.setDate(dayDate.getDate() + d);

        const iso = toLocDate(dayDate);
        const status = data.entries.some((e) => e.date === iso && e.reached);
        const isToday = dayDate.getTime() === today.getTime();

        weekData.push({ date: dayDate, status, isToday });
      }
      params.push(weekData);
    }
    return params;
    // biome-ignore lint/correctness/useExhaustiveDependencies: intentional
  }, [data, today, toLocDate]);

  // Interaction Handlers
  const handleCheckIn = (targetDate: Date) => {
    if (!onChange) {
      logger.warn('No onChange handler provided');
      return;
    }
    const iso = toLocDate(targetDate);
    const newContent = checkIn(content, iso);

    onChange(newContent);
  };

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const isCheckedToday = isCheckedIn(content, toLocDate(today));
  const isCheckedYesterday = isCheckedIn(content, toLocDate(yesterday));

  // Render Month Labels
  // We need to check where months change in the columns.
  const monthLabels = useMemo(() => {
    const labels: { index: number; label: string }[] = [];
    let lastMonth = -1;

    matrix.forEach((week, index) => {
      // Check the first day of the week to decide month label?
      // Or check if the week contains the 1st of a month?
      // GitHub puts label over the column where the month starts roughly.
      const firstDay = week[0]?.date;
      if (!firstDay) return;
      const month = firstDay.getMonth();
      if (month !== lastMonth) {
        labels.push({ index, label: firstDay.toLocaleString('default', { month: 'short' }) });
        lastMonth = month;
      }
    });
    return labels;
  }, [matrix]);

  const streakText = useMemo(() => {
    if (stats.currentStreak > 0) {
      const humanReadable = formatDaysHumanReadable(stats.currentStreak);
      const extra = humanReadable ? ` ${humanReadable}` : '';
      return `You reached ${stats.currentStreak} goal${stats.currentStreak === 1 ? '' : 's'} in a row!${extra} Total: ${stats.totalCount}`;
    }
    return `Start a streak today! Total completed: ${stats.totalCount}`;
  }, [stats]);

  const cell = (day: { status: boolean; isToday: boolean }) =>
    cn(
      'rounded-[3px] transition-colors',
      day.status ? 'bg-[var(--k-data-4)]' : 'bg-[var(--k-data-0)]',
      day.isToday && 'ring-1 ring-[var(--k-fg2)]',
    );

  const renderCheckIn = (label: string, done: boolean, date: Date) => (
    <Button
      kind={done ? 'ghost' : 'secondary'}
      size="sm"
      disabled={done}
      onClick={(e) => {
        e.stopPropagation();
        handleCheckIn(date);
      }}
    >
      {done && <CheckCircle size={16} strokeWidth={1.7} aria-hidden="true" />}
      {label}
    </Button>
  );

  if (mode === 'MOBILE_COLLAPSED') {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full p-2 text-center gap-1">
        <div className="flex gap-4 items-center">
          <Flame size={24} strokeWidth={1.7} className="text-[var(--k-fg2)]" />
          <Stat value={String(stats.currentStreak)} label="days" />
          <div className="w-px h-6 bg-[var(--k-line2)]" />
          <Stat value={String(stats.weekStreak)} label="weeks" />
        </div>

        {(!isCheckedToday || !isCheckedYesterday) && (
          <div className="flex gap-2 mt-2">
            {!isCheckedToday && renderCheckIn('Check in today', false, today)}
            {!isCheckedYesterday && renderCheckIn('Check in yesterday', false, yesterday)}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'MOBILE_EXPANDED') {
    return (
      <CompactWidgetLayout>
        <CompactHero className="flex-1 justify-center">
          <div
            className={cn(
              'p-4 rounded-full mb-4',
              isCheckedToday
                ? 'bg-[var(--k-fg)] text-[var(--k-bg)]'
                : 'bg-[var(--k-paper2)] text-[var(--k-fg2)]',
            )}
          >
            <Flame size={48} strokeWidth={1.7} />
          </div>

          <div className="text-k-title text-[var(--k-fg)] mb-1">
            {stats.currentStreak} day streak
          </div>
          <div className="text-k-body text-[var(--k-fg2)] mb-6">
            {isCheckedToday ? 'You crushed it today!' : 'Keep the flame alive!'}
          </div>

          <Button
            kind={isCheckedToday ? 'ghost' : 'secondary'}
            disabled={isCheckedToday}
            onClick={(e) => {
              e.stopPropagation();
              handleCheckIn(today);
            }}
          >
            <CheckCircle size={16} strokeWidth={1.7} aria-hidden="true" />
            {isCheckedToday ? 'Done' : 'Check in'}
          </Button>
        </CompactHero>

        <div className="mt-auto border-t border-[var(--k-line2)] pt-4 pb-2">
          <div className="text-k-meta text-[var(--k-mut)] mb-2 text-center">Last 20 weeks</div>
          <div className="flex justify-center gap-[2px]">
            {matrix.map((week) => (
              <div
                key={toLocDate((week[0] as { date: Date }).date)}
                className="flex flex-col gap-[2px]"
              >
                {week.map((day) => (
                  <div key={toLocDate(day.date)} className={cn('w-2.5 h-2.5', cell(day))} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </CompactWidgetLayout>
    );
  }

  return (
    <div className={cn('flex flex-col w-full gap-4', mode === 'SMALL' ? 'h-full' : 'min-h-full')}>
      {/* Body scrolls in a small tile so the check-in footer below stays visible. */}
      <div
        className={cn(
          'flex flex-col gap-4 flex-1',
          mode === 'SMALL' && 'min-h-0 overflow-y-auto custom-scrollbar',
        )}
      >
        {/* Activity Graph */}
        <div className="flex flex-col overflow-x-auto pb-2 min-h-0 shrink-0 custom-scrollbar">
          <div className="flex flex-col gap-1 mx-auto">
            <div className="flex text-k-meta text-[var(--k-mut)] h-4 relative">
              {monthLabels.map((l) => (
                <div key={l.index} className="absolute" style={{ left: `${l.index * 14}px` }}>
                  {l.label}
                </div>
              ))}
            </div>

            <div className="flex gap-[2px]">
              {matrix.map((week) => (
                <div
                  key={toLocDate((week[0] as { date: Date }).date)}
                  className="flex flex-col gap-[2px]"
                >
                  {week.map((day) => (
                    <div
                      key={toLocDate(day.date)}
                      title={`${day.date.toDateString()}${day.status ? ' (Done)' : ''}`}
                      className={cn('w-3 h-3', cell(day))}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-6 flex-wrap">
          <Stat value={String(stats.currentStreak)} label="days" />
          <Stat value={String(stats.weekStreak)} label="weeks" />
          <Stat value={String(stats.totalCount)} label="total" />
        </div>

        <div className="mt-auto pt-2 text-k-meta text-[var(--k-mut)]">{streakText}</div>
      </div>

      <div
        className={cn(
          'flex gap-2 flex-wrap shrink-0',
          mode === 'SMALL' && 'pt-2',
          mode !== 'SMALL' && 'pt-4',
          mode === 'FOCUS' && 'p-4 border-t border-[var(--k-line2)]',
        )}
      >
        {renderCheckIn(isCheckedToday ? 'Today done' : 'Check in today', isCheckedToday, today)}
        {renderCheckIn(
          isCheckedYesterday ? 'Yesterday done' : 'Check in yesterday',
          isCheckedYesterday,
          yesterday,
        )}
      </div>
    </div>
  );
};
