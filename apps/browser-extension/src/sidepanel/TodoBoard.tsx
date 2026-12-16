import { PRIORITY_RANK, TODO_COLOR_HEX, type TodoStatus } from '@kaihuman/formats';
import { useEffect, useState } from 'preact/hooks';
import type { BoardTodo, TodoAction } from '../background/todo-board.js';
import { Chip } from '../components/atoms.js';
import { send } from '../palette/port.js';
import { errorText, Heading, iconButton, listClass, rowShell } from './controls.js';
import { StatusDot } from './StatusChips.js';

const FALLBACK_COLOR = '#5f6b7d';

const status = (status: TodoStatus): TodoAction => ({ type: 'status', status });

/** The actions a todo offers: start only from open, back to open only from in-progress. */
export const todoActions = (todo: Pick<BoardTodo, 'status'>) => {
  const actions: { label: string; title: string; action: TodoAction }[] = [];
  if (todo.status === 'backlog') {
    actions.push({ label: '▶', title: 'Start', action: status('in-progress') });
  } else {
    actions.push({ label: '↩', title: 'Back to open', action: status('backlog') });
  }
  actions.push(
    { label: '✓', title: 'Done', action: status('done') },
    { label: '✕', title: 'Reject', action: status('rejected') },
  );
  return actions;
};

/** Open and in-progress todos of every `.todos.md`, highest priority first. */
export function TodoBoard({ readOnly = false }: { readOnly?: boolean }) {
  const [todos, setTodos] = useState<BoardTodo[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = (message: object) => {
    setBusy(true);
    send(message)
      .then((response) => {
        setError(undefined);
        if (Array.isArray(response?.todos)) setTodos(response.todos);
      })
      .catch((failure) => setError(errorText(failure)))
      .finally(() => setBusy(false));
  };

  useEffect(() => run({ type: 'GET_OPEN_TODOS' }), []);

  if (!todos && !error) return null;
  const update = (todo: BoardTodo, todoAction: TodoAction) =>
    run({ type: 'UPDATE_TODO', path: todo.path, id: todo.id, text: todo.text, todoAction });

  return (
    <section class="flex flex-col gap-1" aria-label="Todos">
      <Heading title="Todos" count={todos?.length} />
      {error && <p class="m-0 px-4 text-nt-meta text-[var(--k-bad)]">{error}</p>}
      {todos?.length === 0 && <p class="m-0 px-4 text-nt-meta text-nt-muted">Nothing open.</p>}
      <ul class={listClass}>
        {todos?.map((todo) => {
          const color = todo.color ? TODO_COLOR_HEX[todo.color] : FALLBACK_COLOR;
          const rank = todo.priority ? PRIORITY_RANK[todo.priority] : 0;
          const active = todo.status === 'in-progress';
          return (
            <li
              key={`${todo.path}:${todo.id}`}
              data-status={todo.status}
              data-kind="row"
              class={`flex flex-col gap-1 ${rowShell}`}
            >
              <div class="flex items-start gap-1.5">
                {rank > 0 && (
                  <span
                    data-priority={rank}
                    title={todo.priority}
                    class="shrink-0 text-nt-row text-[var(--k-bad)]"
                  >
                    {'!'.repeat(rank)}
                  </span>
                )}
                <span class="min-w-0 flex-1 text-nt-row [overflow-wrap:anywhere]">{todo.text}</span>
              </div>
              <div class="flex items-center gap-1.5 text-nt-meta">
                <Chip>
                  <StatusDot tone={active ? 'good' : 'plain'} />
                  {active ? 'In progress' : 'Open'}
                </Chip>
                <span class="min-w-0 flex-1 truncate text-nt-muted" title={todo.path}>
                  <span data-stream-dot aria-hidden="true" style={{ color }}>
                    ●{' '}
                  </span>
                  {todo.stream}
                </span>
                <button
                  type="button"
                  title="Change priority"
                  aria-label="Change priority"
                  class={iconButton}
                  disabled={busy || readOnly}
                  onClick={() => update(todo, { type: 'cycle-priority' })}
                >
                  !
                </button>
                {todoActions(todo).map(({ label, title, action }) => (
                  <button
                    key={title}
                    type="button"
                    title={title}
                    aria-label={title}
                    class={iconButton}
                    disabled={busy || readOnly}
                    onClick={() => update(todo, action)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
