import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { KanbanBoardController } from '../screens/kanban-board.js';
import type { RepoFiles } from '../screens/quick-capture.js';
import { BOARD_MODES, BoardHub, type BoardMode, parseBoardMode } from './board-hub.js';

afterEach(cleanup);

const files = (): RepoFiles =>
  ({
    appFolder: () => '.kh',
    exists: () => true,
    todoPaths: () => ['.kh/inbox.todos.md'],
    read: async () => '- [ ] pay rent\n::due:: 2020-01-01\n- [>] ship it\n',
    write: async () => {},
  }) as unknown as RepoFiles;

function Harness({ initial }: { initial: BoardMode }) {
  const [mode, setMode] = useState(initial);
  return (
    <BoardHub mode={mode} onModeChange={setMode} controller={new KanbanBoardController(files())} />
  );
}

describe('parseBoardMode', () => {
  it('defaults to streams', () => {
    expect(parseBoardMode(undefined)).toBe('streams');
    expect(parseBoardMode('nonsense')).toBe('streams');
  });
  it('accepts each mode, including a repeated query value', () => {
    for (const m of BOARD_MODES) expect(parseBoardMode(m.value)).toBe(m.value);
    expect(parseBoardMode(['tasks', 'board'])).toBe('tasks');
  });
});

describe('BoardHub', () => {
  it('orders the switch Streams · Tasks · Board', () => {
    expect(BOARD_MODES.map((m) => m.label)).toEqual(['Streams', 'Tasks', 'Board']);
  });

  it('opens on streams and switches to tasks and board', async () => {
    render(<Harness initial={parseBoardMode(undefined)} />);
    const sel = (l: string) =>
      screen.getByRole('button', { name: l }).getAttribute('aria-selected');
    expect(sel('Streams')).toBe('true');
    expect(screen.queryByTestId('board-status')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tasks' }));
    await waitFor(() => expect(screen.getByTestId('tasks-view')).toBeTruthy());
    expect(sel('Tasks')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Board' }));
    await waitFor(() => expect(screen.getByTestId('board-status')).toBeTruthy());
    expect(screen.queryByTestId('board-view-toggle')).toBeNull();
  });
});
