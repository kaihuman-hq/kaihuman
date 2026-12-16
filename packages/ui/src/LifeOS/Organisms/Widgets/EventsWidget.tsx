import { type EventsData, getUpcomingEvents, parseEvents } from '@kaihuman/formats';
import { Calendar, Gift } from 'lucide-preact';
import { useMemo } from 'preact/hooks';
import { cn } from '../../../utils';
import { Row } from '../../Atoms/Row';
import { MonoText } from '../../Atoms/Typography';

export interface EventsWidgetProps {
  content: string;
  mode: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED';
  className?: string; // For layout flexibility
}

// The formats package labels events in capitals ("IN 4 DAYS"); display is sentence case.
const sentence = (label: string) => label.charAt(0) + label.slice(1).toLowerCase();

export const EventsWidget = ({ content, mode, className }: EventsWidgetProps) => {
  const data: EventsData = useMemo(() => parseEvents(content), [content]);
  const upcoming = useMemo(
    () =>
      getUpcomingEvents(data, mode === 'SMALL' ? 8 : mode === 'MOBILE_EXPANDED' ? 12 : undefined),
    [data, mode],
  );

  if (upcoming.length === 0) {
    return (
      <div
        className={cn(
          'flex flex-col h-full w-full justify-center items-center text-[var(--k-mut)]',
          className,
        )}
      >
        <MonoText>No upcoming events.</MonoText>
      </div>
    );
  }

  const total = getUpcomingEvents(data, 100).length;
  const scrolls = mode === 'SMALL' || mode === 'MOBILE_EXPANDED';

  return (
    <div className={cn('flex flex-col w-full', scrolls ? 'h-full' : 'min-h-full', className)}>
      <div className="flex justify-end items-center mb-2 shrink-0">
        <span className="text-k-meta text-[var(--k-mut)]">
          {upcoming.length} event{upcoming.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div
        className={cn(
          'flex-1 min-h-0',
          scrolls
            ? 'overflow-y-auto [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]'
            : 'overflow-visible',
        )}
      >
        {upcoming.map((item) => (
          <Row
            key={`${item.entry.name}-${item.date.toISOString()}`}
            title={
              <span className="flex items-center gap-2">
                <span className="shrink-0 text-[var(--k-fg2)]">
                  {item.entry.type === 'birthday' ? (
                    <Gift size={16} strokeWidth={1.7} />
                  ) : (
                    <Calendar size={16} strokeWidth={1.7} />
                  )}
                </span>
                <span className="truncate">{item.entry.name}</span>
              </span>
            }
            meta={
              <span className="text-k-time tabular-nums">
                {item.date.toLocaleDateString(undefined, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            }
            right={
              <span className={item.daysUntil <= 1 ? 'font-medium text-[var(--k-fg)]' : undefined}>
                {sentence(item.durationLabel)}
              </span>
            }
          />
        ))}
      </div>

      {scrolls && total > upcoming.length && (
        <div className="shrink-0 pt-2 text-k-meta text-[var(--k-mut)]">
          + {total - upcoming.length} more in Focus Mode
        </div>
      )}
    </div>
  );
};
