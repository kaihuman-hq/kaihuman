import type { WidgetTodoSnapshot } from '@kaihuman/core';

type CountSource = {
  counts: Pick<WidgetTodoSnapshot['counts'], 'inbox' | 'inProgress' | 'backlog'>;
};

/** Open = inbox, backlog or in progress, the snapshot's own definition (done and rejected are excluded). */
export const openTodoCount = (snapshot: CountSource | undefined): number =>
  snapshot ? snapshot.counts.inbox + snapshot.counts.inProgress + snapshot.counts.backlog : 0;

/** Sets the app icon badge to the open-todo count (0 clears it). Never throws: web and Android lack it. */
export async function applyBadge(
  setBadge: (count: number) => Promise<unknown>,
  snapshot: CountSource | undefined,
): Promise<void> {
  try {
    await setBadge(openTodoCount(snapshot));
  } catch {
    // Unsupported platform or badge permission denied: the badge is cosmetic.
  }
}
