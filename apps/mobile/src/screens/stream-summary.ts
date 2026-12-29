import type { TodoData, TodoStatus } from '@kaihuman/formats';

/** Rows a stream card shows before "Show all": enough to see what's next, short enough to scan many lists. */
export const STREAM_PREVIEW = 5;

export interface StreamSummary {
  /** Backlog plus in progress. */
  open: number;
  active: number;
  done: number;
  /** Everything not rejected: a dropped item is neither work left nor work done. */
  total: number;
  /** done / total, 0 for an empty list. */
  progress: number;
}

export function streamSummary(data: Pick<TodoData, 'items'>): StreamSummary {
  let open = 0;
  let active = 0;
  let done = 0;
  for (const { status } of data.items) {
    if (status === 'backlog') open++;
    else if (status === 'in-progress') {
      open++;
      active++;
    } else if (status === 'done') done++;
  }
  const total = open + done;
  return { open, active, done, total, progress: total ? done / total : 0 };
}

/** What a tap on the row's check does: finish open work, reopen closed work. */
export const checkTarget = (status: TodoStatus): TodoStatus =>
  status === 'backlog' || status === 'in-progress' ? 'done' : 'backlog';

/** A preview of the first rows; one leftover row is shown rather than hidden behind a link. */
export function visibleRows<T>(
  rows: readonly T[],
  expanded: boolean,
  limit = STREAM_PREVIEW,
): { shown: readonly T[]; hidden: number } {
  if (expanded || rows.length <= limit + 1) return { shown: rows, hidden: 0 };
  return { shown: rows.slice(0, limit), hidden: rows.length - limit };
}
