import type { WidgetTodoSnapshot } from '@kaihuman/core';

type CountSource = Pick<WidgetTodoSnapshot, 'items' | 'timeZone'>;

/** YYYY-MM-DD in `timeZone`; en-CA formats dates that way. */
const localDay = (ms: number, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(ms);

/**
 * Open items due today or overdue. Undated and future items stay out: the badge flags what
 * needs doing now. "Today" is taken at call time, not from the snapshot, so it rolls over at midnight.
 */
export const dueTodoCount = (snapshot: CountSource | undefined, now = Date.now()): number => {
  if (!snapshot) return 0;
  const today = localDay(now, snapshot.timeZone);
  return snapshot.items.filter(
    (i) => i.status !== 'done' && i.status !== 'rejected' && !!i.dueDate && i.dueDate <= today,
  ).length;
};

/** Sets the app icon badge to the due-todo count (0 clears it). Never throws: web and Android lack it. */
export async function applyBadge(
  setBadge: (count: number) => Promise<unknown>,
  snapshot: CountSource | undefined,
  now = Date.now(),
): Promise<void> {
  try {
    await setBadge(dueTodoCount(snapshot, now));
  } catch {
    // Unsupported platform or badge permission denied: the badge is cosmetic.
  }
}
