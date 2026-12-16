import {
  getCurrentTimeInZone,
  getISOWeekNumber,
  getYearProgress,
  parseTimezones,
  type TimezoneData,
} from '@kaihuman/formats';
import { Calendar, Globe, Trash2 } from 'lucide-preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { cn } from '../../../utils';
import { Chip } from '../../Atoms/Chip';
import { MonoText } from '../../Atoms/Typography';

export interface TimezoneWidgetProps {
  content: string;
  mode: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED';
  className?: string;
  onChange?: (newContent: string) => void;
}

export const TimezoneWidget = ({ content, mode, className, onChange }: TimezoneWidgetProps) => {
  const data: TimezoneData = useMemo(() => parseTimezones(content), [content]);

  // Ticker for live clock — pauses when the tab is hidden to avoid wasted work
  const [_now, setNow] = useState(Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      timer = setInterval(() => setNow(Date.now()), 1000);
    };
    const stop = () => clearInterval(timer);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const yearProgress = getYearProgress();

  // If no data, show placeholder
  if (data.timezones.length === 0) {
    return (
      <div
        className={cn(
          'flex flex-col h-full w-full justify-center items-center text-[var(--k-mut)]',
          className,
        )}
      >
        <Globe size={24} className="mb-2 opacity-50" />
        <MonoText>No timezones configured</MonoText>
      </div>
    );
  }

  // Primary Timezone (First one)
  const primaryTz = data.timezones[0];
  if (!primaryTz) return null; // Should be handled by length check above, but for TS safety
  const _primaryTime = getCurrentTimeInZone(primaryTz.name);

  // Logic for User's Local Time (System Time) - Used as main display in both modes
  const localTzName = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localTime = getCurrentTimeInZone(localTzName);

  if (mode === 'SMALL' || mode === 'MOBILE_EXPANDED') {
    return (
      <div className={cn('flex flex-col h-full w-full p-2', className)}>
        {/* Top: Local Time Info */}
        <div className="flex-1 flex flex-col justify-center items-center text-center">
          <span className="text-k-title tabular-nums text-[var(--k-fg)] mb-1">
            {localTime.time}
          </span>

          <div className="flex items-center gap-2 text-[var(--k-mut)] mb-2">
            <Calendar size={16} strokeWidth={1.7} />
            <MonoText className="text-k-meta">{localTime.date}</MonoText>
          </div>

          <Chip>Week {getISOWeekNumber(new Date())}</Chip>

          <MonoText className="text-k-meta text-[var(--k-mut)] mt-2">
            {localTzName.replace('_', ' ')}
          </MonoText>
        </div>

        {/* Extra Timezones */}
        <div className="flex w-full gap-2 mt-2 mb-2">
          {data.timezones.slice(0, 2).map((tz) => {
            const tzTime = getCurrentTimeInZone(tz.name);
            const city = tz.cities[0] || tz.name.split('/')[1]?.replace(/_/g, ' ') || tz.name;
            return (
              <div
                key={tz.id}
                className="flex-1 flex flex-col items-center bg-[var(--k-pane)] rounded-[14px] px-2 py-2 min-w-0"
              >
                <span className="text-k-row tabular-nums text-[var(--k-fg)]">{tzTime.time}</span>
                <MonoText className="text-k-meta text-[var(--k-mut)] truncate w-full text-center">
                  {city}
                </MonoText>
              </div>
            );
          })}
        </div>

        {/* Bottom: Year Progress */}
        <div className="mt-auto pt-4 border-t border-[var(--k-line)]">
          <div className="flex justify-between items-end mb-1">
            <MonoText className="text-k-meta text-[var(--k-mut)]">
              Day {yearProgress.dayOfYear}
            </MonoText>
            <MonoText className="text-k-meta text-[var(--k-mut)]">
              {yearProgress.daysRemaining} left
            </MonoText>
          </div>

          <div className="h-1.5 w-full bg-[var(--k-paper2)] rounded-full overflow-hidden relative">
            <div
              className="absolute top-0 left-0 bottom-0 bg-[var(--k-fg2)] rounded-full transition-all duration-1000"
              style={{ width: `${yearProgress.percentage}%` }}
            />
          </div>
          <div className="text-center mt-1">
            <MonoText className="text-k-meta tabular-nums text-[var(--k-fg)]">
              {yearProgress.percentage.toFixed(1)}%
            </MonoText>
          </div>
        </div>
      </div>
    );
  }

  // FOCUS MODE
  return (
    <div className={cn('flex flex-col h-full w-full', className)}>
      <div className="flex justify-between items-center mb-6 shrink-0">
        <div className="flex items-end gap-4">
          <span className="text-k-title tabular-nums text-[var(--k-fg)]">{localTime.time}</span>
          <div className="flex flex-col pb-1">
            <MonoText className="text-k-row text-[var(--k-fg2)]">
              {localTzName.replace('_', ' ')}
            </MonoText>
            <MonoText className="text-k-meta text-[var(--k-mut)]">{localTime.date}</MonoText>
          </div>
        </div>
      </div>

      <h3 className="text-k-row text-[var(--k-fg)] border-b border-[var(--k-line)] pb-2 mb-4">
        World clock
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto pr-2 pb-4">
        {data.timezones.map((tz) => {
          const time = getCurrentTimeInZone(tz.name);
          const _isPrimary = tz.id === primaryTz.id;

          return (
            <div
              key={tz.id}
              className="bg-[var(--k-pane)] rounded-[14px] p-4 relative group transition-colors"
            >
              <div className="flex justify-between items-start mb-2">
                <MonoText className="text-k-meta text-[var(--k-mut)]">
                  {tz.cities.join(', ')}
                </MonoText>
                {onChange && (
                  <button
                    type="button"
                    onClick={() => {
                      // Remove logic
                      const newData = {
                        ...data,
                        timezones: data.timezones.filter((t) => t.id !== tz.id),
                      };
                      onChange(JSON.stringify(newData, null, 2));
                    }}
                    className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 text-[var(--k-mut)] hover:text-[var(--k-bad)] transition-all p-1"
                  >
                    <Trash2 size={16} strokeWidth={1.7} />
                  </button>
                )}
              </div>
              <div className="flex justify-between items-end">
                <span className="text-k-title tabular-nums text-[var(--k-fg)]">{time.time}</span>
                <div className="text-right">
                  <MonoText className="text-k-time tabular-nums text-[var(--k-mut)] block">
                    {time.date}
                  </MonoText>
                  <MonoText className="text-k-time tabular-nums text-[var(--k-fg2)] block mt-0.5">
                    {tz.offset}
                  </MonoText>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Year Progress Large */}
      <div className="mt-auto border-t border-[var(--k-line)] pt-6">
        <h3 className="text-k-row text-[var(--k-fg)] mb-4">
          Year progress {new Date().getFullYear()}
        </h3>
        <div className="relative h-3 w-full bg-[var(--k-paper2)] rounded-full overflow-hidden">
          <div
            className="absolute top-0 left-0 bottom-0 bg-[var(--k-fg2)]"
            style={{ width: `${yearProgress.percentage}%` }}
          />
        </div>
        <div className="flex justify-between mt-2">
          <div className="text-left">
            <MonoText className="text-k-row text-[var(--k-fg)]">
              {yearProgress.dayOfYear} days gone
            </MonoText>
            <MonoText className="text-k-meta text-[var(--k-mut)]">
              {yearProgress.percentage.toFixed(2)}% completed
            </MonoText>
          </div>
          <div className="text-right">
            <MonoText className="text-k-row text-[var(--k-fg)]">
              {yearProgress.daysRemaining} days left
            </MonoText>
            <MonoText className="text-k-meta text-[var(--k-mut)]">
              Until {new Date().getFullYear() + 1}
            </MonoText>
          </div>
        </div>
      </div>
    </div>
  );
};
