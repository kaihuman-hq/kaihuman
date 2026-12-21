import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KaihumanShared } from '../../../modules/kaihuman-shared/index.js';
import { FocusSessionController } from '../../../src/screens/focus-session.js';
import { KanbanBoardController } from '../../../src/screens/kanban-board.js';
import { todoDetailHref } from '../../../src/screens/todo-detail.js';
import { useTheme } from '../../../src/theme/theme.js';
import { HeaderIconButton } from '../../../src/ui/index.js';
import { BoardHub, parseBoardMode } from '../../../src/views/board-hub.js';

export default function Board() {
  const params = useLocalSearchParams<{
    milestone?: string | string[];
    item?: string | string[];
    mode?: string | string[];
  }>();
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const [mode, setMode] = useState(() => parseBoardMode(params.mode));
  // A later deep link (`?mode=tasks`) wins over the last tapped mode.
  const [seen, setSeen] = useState(params.mode);
  if (seen !== params.mode) {
    setSeen(params.mode);
    setMode(parseBoardMode(params.mode));
  }
  const milestoneId = first(params.milestone);
  const itemId = first(params.item);
  const controller = useMemo(() => {
    const c = new KanbanBoardController();
    c.pin({ milestoneId, itemId });
    return c;
  }, [milestoneId, itemId]);
  const focus = useMemo(() => new FocusSessionController(KaihumanShared), []);
  const router = useRouter();
  const { platform } = useTheme();
  const add = () => router.push('/quick-todo');
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Board',
          // iOS puts the create action in the navigation bar; Android gets the FAB inside the view.
          headerRight:
            platform === 'ios'
              ? () => <HeaderIconButton icon="add" accessibilityLabel="Add todo" onPress={add} />
              : undefined,
        }}
      />
      <BoardHub
        mode={mode}
        onModeChange={setMode}
        controller={controller}
        focus={focus}
        onOpenTodo={(id) => router.push(todoDetailHref(id))}
        onAddTodo={platform === 'ios' ? undefined : add}
      />
    </>
  );
}
