import type { Glance } from './types.js';

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** `a`, `a and b`, `a, b and c`. */
const joined = (parts: readonly string[]): string =>
  parts.length < 2
    ? (parts[0] ?? '')
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

/**
 * The line under a dashboard's name: what on this page wants attention now. "Nothing overdue" is
 * said only when the page has todos to be overdue; a page of figures falls back to its size.
 */
export function dashboardSummary(glances: readonly Glance[], tiles: number): string {
  const todos = glances.filter((g) => g.counts !== undefined);
  const overdue = todos
    .flatMap((g) => g.counts ?? [])
    .filter((c) => c.label === 'overdue')
    .reduce((sum, c) => sum + c.value, 0);
  const behind = glances.filter((g) => g.attention).length;
  const running = glances.some((g) => g.live);
  const parts = [
    overdue > 0 ? `${count(overdue, 'todo')} overdue` : '',
    behind > 0 ? `${count(behind, 'habit')} behind` : '',
    running ? 'a timer running' : '',
  ].filter(Boolean);
  if (parts.length > 0) {
    const text = joined(parts);
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
  }
  return todos.length > 0 ? 'Nothing overdue.' : count(tiles, 'tile');
}
