import { useMemo } from 'react';
import type { FocusSessionController } from '../screens/focus-session.js';
import type { KanbanBoardController } from '../screens/kanban-board.js';
import { SegmentedControl } from '../ui/index.js';
import { useModeUsage } from '../usage/usage.js';
import { KanbanView } from './kanban-view.js';
import { TasksView } from './tasks-view.js';

export const BOARD_MODES = [
  { value: 'streams', label: 'Streams' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'board', label: 'Board' },
] as const;

export type BoardMode = (typeof BOARD_MODES)[number]['value'];

/** Streams unless a deep link (`/board?mode=tasks`) names another mode. */
export const parseBoardMode = (raw: string | string[] | undefined): BoardMode => {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return BOARD_MODES.some((m) => m.value === v) ? (v as BoardMode) : 'streams';
};

export interface BoardHubProps {
  mode: BoardMode;
  onModeChange: (mode: BoardMode) => void;
  controller: KanbanBoardController;
  focus?: FocusSessionController;
  onOpenTodo?: (id: string) => void;
  onAddTodo?: () => void;
}

/** One screen for the three ways to look at todos; the switch sits on top of each. */
export function BoardHub({
  mode,
  onModeChange,
  controller,
  focus,
  onOpenTodo,
  onAddTodo,
}: BoardHubProps) {
  useModeUsage('board', mode);
  const header = useMemo(
    () => (
      <SegmentedControl
        testID="board-mode"
        options={BOARD_MODES}
        value={mode}
        onChange={onModeChange}
      />
    ),
    [mode, onModeChange],
  );
  if (mode === 'tasks') return <TasksView controller={controller} header={header} />;
  return (
    <KanbanView
      controller={controller}
      focus={focus}
      onOpenTodo={onOpenTodo}
      onAddTodo={onAddTodo}
      view={mode}
      header={header}
    />
  );
}
