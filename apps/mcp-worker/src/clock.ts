/**
 * The widget formats store local times ("checked in on 2026-11-05", "clocked in at 08:30") and
 * their helpers read them off a `Date` with `getHours()` and friends. A worker runs in UTC, so
 * those helpers get `wall`: a `Date` whose UTC fields show the user's local time. Real instants
 * (`::created::`, `updatedAt`) always come from `now`.
 */
export interface Clock {
  now: Date;
  /** Local wall-clock time dressed up as UTC. Never store it as an instant. */
  wall: Date;
  /** Local `YYYY-MM-DD`. */
  today: string;
  timeZone: string;
}

export const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value !== '';
  } catch {
    return false;
  }
};

export function clockAt(now: Date, timeZone: string): Clock {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(now);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = new Date(
    Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')),
  );
  return { now, wall, today: wall.toISOString().slice(0, 10), timeZone };
}
