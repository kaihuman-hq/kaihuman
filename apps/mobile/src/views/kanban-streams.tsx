import {
  actionsFor,
  PRIORITY_LABELS,
  type StreamMode,
  TODO_COLOR_HEX,
  TODO_COLORS,
  type TodoColor,
  type TodoItem,
  type TodoPriority,
  type TodoStatus,
} from '@kaihuman/formats';
import { useDeferredValue, useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import type { Stream } from '../screens/kanban-board.js';
import { jumpStreams, loadLastStream, saveLastStream } from '../screens/stream-jump.js';
import {
  checkTarget,
  STREAM_PREVIEW,
  streamSummary,
  visibleRows,
} from '../screens/stream-summary.js';
import { dueBadge } from '../screens/todo-due.js';
import { useTheme } from '../theme/theme.js';
import {
  Badge,
  type BadgeTone,
  Button,
  Chip,
  contentKeys,
  EmptyState,
  Icon,
  type IconName,
  KeyboardLift,
  ListRow,
  Section,
  type SwipeAction,
  Text,
  TextField,
} from '../ui/index.js';

const PRIORITY_TONE: Record<TodoPriority, BadgeTone> = {
  high: 'neutral',
  'super-high': 'warning',
  'ultra-high': 'danger',
};

const STATUS_ICON: Record<TodoStatus, IconName> = {
  backlog: 'refresh',
  'in-progress': 'timer',
  done: 'check',
  rejected: 'close',
};

/** Verbs for the swipe buttons (~80pt wide) and the row sheet. */
const STATUS_LABEL: Record<TodoStatus, string> = {
  backlog: 'Backlog',
  'in-progress': 'Start',
  done: 'Done',
  rejected: 'Reject',
};

/** With only a few lists, the chips above already jump to one; the field earns its space past that. */
const JUMP_FIELD_MIN_LISTS = 4;

export const streamName = (path: string): string =>
  path
    .split('/')
    .pop()
    ?.replace(/\.todos\.md$/, '') ?? path;

export interface StreamsListProps {
  streams: readonly Stream[];
  mode: StreamMode;
  onStatus: (path: string, index: number, status: TodoStatus) => void;
  onCyclePriority: (path: string, index: number) => void;
  onAdd: (path: string, text: string) => void;
  onColor: (path: string, color?: TodoColor) => void;
  /** `to` is a position in the file. */
  onMove: (path: string, from: number, to: number) => void;
  /** Opens the due-date sheet for an item. */
  onDue?: (path: string, index: number, item: TodoItem) => void;
  onOpenTodo?: (id: string) => void;
}

/**
 * The Streams view: one card per todo file. Each card leads with its name, colour and progress,
 * rows finish with one tap on their check, and the add field sits at the card's foot.
 */
export function StreamsList({
  streams,
  mode,
  onStatus,
  onCyclePriority,
  onAdd,
  onColor,
  onMove,
  onDue,
  onOpenTodo,
}: StreamsListProps) {
  const { spacing } = useTheme();
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ path: string; pos: number } | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [lastPath, setLastPath] = useState(loadLastStream);
  // Set by submitting the jump field: the list whose add field takes focus.
  const [focusPath, setFocusPath] = useState<string | null>(null);
  if (streams.length === 0) {
    return <EmptyState icon="empty" title="No streams" message="Todo files appear here." />;
  }
  const shown = jumpStreams(streams, deferredQuery, streamName, lastPath);
  return (
    <View style={{ gap: spacing.md }}>
      {mode === 'active' && streams.length >= JUMP_FIELD_MIN_LISTS ? (
        <TextField
          label="Jump to list"
          testID="stream-jump"
          placeholder="List name, then return to add"
          autoCapitalize="none"
          returnKeyType="go"
          clearable
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setFocusPath(null);
          }}
          onSubmitEditing={() => setFocusPath(shown[0]?.path ?? null)}
        />
      ) : null}
      {shown.length === 0 ? (
        <EmptyState
          icon="empty"
          title="No matching list"
          message={`Nothing named "${deferredQuery}".`}
        />
      ) : null}
      {shown.map((stream) => (
        <StreamCard
          key={stream.path}
          stream={stream}
          mode={mode}
          expanded={expanded[stream.path] ?? false}
          onToggleExpanded={() => setExpanded((e) => ({ ...e, [stream.path]: !e[stream.path] }))}
          focusAdd={focusPath === stream.path}
          onAdd={(text) => {
            onAdd(stream.path, text);
            saveLastStream(stream.path);
            setLastPath(stream.path);
          }}
          onStatus={(index, status) => onStatus(stream.path, index, status)}
          onPickColor={() => setColorFor(stream.path)}
          onMenu={(pos) => setMenu({ path: stream.path, pos })}
          onOpenTodo={onOpenTodo}
        />
      ))}
      {colorFor ? (
        <ColorSheet
          current={streams.find((x) => x.path === colorFor)?.data.color}
          name={streamName(colorFor)}
          onPick={(c) => {
            onColor(colorFor, c);
            setColorFor(null);
          }}
          onClose={() => setColorFor(null)}
        />
      ) : null}
      {menu ? (
        <RowSheet
          streams={streams}
          menu={menu}
          onMove={onMove}
          onStatus={onStatus}
          onCyclePriority={onCyclePriority}
          onDue={onDue}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </View>
  );
}

function StreamCard({
  stream: { path, rows, data },
  mode,
  expanded,
  onToggleExpanded,
  focusAdd,
  onAdd,
  onStatus,
  onPickColor,
  onMenu,
  onOpenTodo,
}: {
  stream: Stream;
  mode: StreamMode;
  expanded: boolean;
  onToggleExpanded: () => void;
  focusAdd: boolean;
  onAdd: (text: string) => void;
  onStatus: (index: number, status: TodoStatus) => void;
  onPickColor: () => void;
  onMenu: (pos: number) => void;
  onOpenTodo?: (id: string) => void;
}) {
  const { colors, spacing } = useTheme();
  const name = streamName(path);
  const summary = streamSummary(data);
  const tint = data.color ? TODO_COLOR_HEX[data.color] : undefined;
  const { shown, hidden } = visibleRows(rows, expanded);
  const keyFor = contentKeys();
  const now = new Date();
  const progressText =
    summary.total === 0
      ? 'No items yet'
      : [
          `${summary.done} of ${summary.total} done`,
          summary.active ? `${summary.active} in progress` : null,
        ]
          .filter(Boolean)
          .join(' · ');

  return (
    <Section animated>
      <View
        key="head"
        testID={`stream-head-${name}`}
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.lg,
          paddingBottom: spacing.md,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 }}>
          <Pressable
            testID={`stream-color-${name}`}
            accessibilityRole="button"
            accessibilityLabel={`List colour: ${data.color ?? 'none'}`}
            hitSlop={14}
            onPress={onPickColor}
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
          >
            <View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: tint ?? 'transparent',
                borderWidth: tint ? 0 : 1.5,
                borderColor: colors.control,
              }}
            />
          </Pressable>
          <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </Text>
          <Text variant="subheadline" tone="secondary">
            {mode === 'active' ? `${summary.open} open` : `${rows.length} closed`}
          </Text>
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`${name}: ${progressText}`}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(summary.progress * 100) }}
          style={{ gap: spacing.xs + 2 }}
        >
          <View
            style={{
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.track,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${Math.round(summary.progress * 100)}%`,
                height: 4,
                borderRadius: 2,
                backgroundColor: tint ?? colors.success,
              }}
            />
          </View>
          <Text variant="footnote" tone="secondary">
            {progressText}
          </Text>
        </View>
      </View>
      {rows.length === 0 ? (
        <View key="empty" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
          <Text variant="subheadline" tone="secondary">
            {mode === 'active' ? 'All clear: nothing open here.' : 'Nothing closed yet.'}
          </Text>
        </View>
      ) : null}
      {shown.map(({ item, index }, pos) => {
        const actions: SwipeAction[] = actionsFor(item.status).map((s) => ({
          label: STATUS_LABEL[s],
          icon: STATUS_ICON[s],
          side: s === 'done' ? 'leading' : 'trailing',
          onPress: () => onStatus(index, s),
        }));
        const badge = dueBadge(item, now);
        const tags = item.tags.map((t) => `#${t}`).join('  ');
        // Priority, due and tags share one line under the title: two lines per row, scannable.
        const meta =
          item.priority || badge || tags ? (
            <>
              {item.priority ? (
                <Badge tone={PRIORITY_TONE[item.priority]} label={PRIORITY_LABELS[item.priority]} />
              ) : null}
              {badge ? <Badge tone={badge.tone} label={badge.label} /> : null}
              {tags ? (
                <Text variant="footnote" tone="secondary" numberOfLines={1}>
                  {tags}
                </Text>
              ) : null}
            </>
          ) : undefined;
        return (
          <ListRow
            key={keyFor(`${path}:${item.text}`)}
            testID={`stream-card-${name}-${index}`}
            title={item.text}
            meta={meta}
            lead={
              <CheckButton
                testID={`stream-check-${name}-${index}`}
                status={item.status}
                text={item.text}
                onPress={() => onStatus(index, checkTarget(item.status))}
              />
            }
            swipeActions={actions}
            onLongPress={() => onMenu(pos)}
            onPress={onOpenTodo ? () => onOpenTodo(`${path}#${index}`) : undefined}
          />
        );
      })}
      {hidden > 0 || (expanded && rows.length > STREAM_PREVIEW + 1) ? (
        <ShowMore
          key="more"
          testID={`stream-more-${name}`}
          label={expanded ? 'Show fewer' : `Show all ${rows.length}`}
          onPress={onToggleExpanded}
        />
      ) : null}
      {mode === 'active' ? (
        <AddRow
          key={focusAdd ? 'add-focus' : 'add'}
          name={name}
          autoFocus={focusAdd}
          onAdd={onAdd}
        />
      ) : null}
    </Section>
  );
}

/** Round check in the row's leading slot: open is a ring, in progress a filled dot, done a filled check. */
function CheckButton({
  status,
  text,
  onPress,
  testID,
}: {
  status: TodoStatus;
  text: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors, metrics } = useTheme();
  const open = status === 'backlog' || status === 'in-progress';
  const label = open
    ? `Mark done: ${text}${status === 'in-progress' ? ' (in progress)' : ''}`
    : `Reopen: ${text}`;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 29,
        height: metrics.hitTarget,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.5 : 1,
      })}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: open ? (status === 'in-progress' ? 2 : 1.5) : 0,
          borderColor: status === 'in-progress' ? colors.accent : colors.control,
          backgroundColor:
            status === 'done'
              ? colors.success
              : status === 'rejected'
                ? colors.fill
                : 'transparent',
        }}
      >
        {status === 'in-progress' ? (
          <View
            style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }}
          />
        ) : status === 'done' ? (
          <Icon name="check" size={14} color={colors.onStatus} weight="semibold" />
        ) : status === 'rejected' ? (
          <Icon name="close" size={12} color={colors.secondaryLabel} weight="semibold" />
        ) : null}
      </View>
    </Pressable>
  );
}

function ShowMore({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors, spacing, metrics } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: metrics.hitTarget,
        justifyContent: 'center',
        paddingHorizontal: spacing.lg,
        backgroundColor: pressed ? colors.pressed : 'transparent',
      })}
    >
      <Text variant="subheadline" weight="500" style={{ color: colors.accent }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Quiet add field at the card's foot; return adds and keeps focus, so a burst of items goes fast. */
function AddRow({
  name,
  autoFocus,
  onAdd,
}: {
  name: string;
  autoFocus: boolean;
  onAdd: (text: string) => void;
}) {
  const theme = useTheme();
  const { colors, spacing, metrics } = theme;
  const [draft, setDraft] = useState('');
  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    onAdd(text);
    setDraft('');
  };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: metrics.rowHeight,
        paddingLeft: metrics.screenMargin,
        paddingRight: spacing.sm,
        borderTopWidth: 1,
        borderTopColor: colors.separator,
      }}
    >
      <View style={{ width: 29, alignItems: 'center' }}>
        <Icon name="add" size={20} color={colors.accent} weight="semibold" />
      </View>
      <TextInput
        testID={`stream-add-${name}`}
        accessibilityLabel={`Add to ${name}`}
        placeholder={`Add to ${name}`}
        placeholderTextColor={colors.tertiaryLabel}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={submit}
        submitBehavior="submit"
        returnKeyType="done"
        autoCapitalize="sentences"
        autoFocus={autoFocus}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        style={[
          theme.type.body,
          {
            flex: 1,
            color: colors.label,
            fontFamily: theme.fontFamily.system,
            paddingVertical: spacing.sm,
            outlineWidth: 0,
            outlineStyle: 'solid',
          },
        ]}
      />
      {draft.trim() ? (
        <Pressable
          testID={`stream-add-submit-${name}`}
          accessibilityRole="button"
          accessibilityLabel={`Add "${draft.trim()}" to ${name}`}
          onPress={submit}
          hitSlop={8}
          style={({ pressed }) => ({
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accentSoft,
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Icon name="check" size={16} color={colors.onAccentSoft} weight="semibold" />
        </Pressable>
      ) : null}
    </View>
  );
}

function Sheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { colors, spacing, shape } = useTheme();
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} visible>
      <KeyboardLift>
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
        >
          <Pressable
            accessible={false}
            style={{
              backgroundColor: colors.surface,
              padding: spacing.lg,
              paddingBottom: spacing.xl,
              gap: spacing.lg,
              borderTopLeftRadius: shape.lg,
              borderTopRightRadius: shape.lg,
            }}
          >
            <View style={{ gap: spacing.xs }}>
              <Text variant="headline" numberOfLines={2}>
                {title}
              </Text>
              {subtitle ? (
                <Text variant="footnote" tone="secondary">
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {children}
          </Pressable>
        </Pressable>
      </KeyboardLift>
    </Modal>
  );
}

function SheetLabel({ children }: { children: string }) {
  return (
    <Text variant="footnote" weight="500" tone="secondary">
      {children}
    </Text>
  );
}

function ColorSheet({
  name,
  current,
  onPick,
  onClose,
}: {
  name: string;
  current?: TodoColor;
  onPick: (color?: TodoColor) => void;
  onClose: () => void;
}) {
  const { colors, spacing } = useTheme();
  return (
    <Sheet title="List colour" subtitle={name} onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {TODO_COLORS.map((c) => (
          <Pressable
            key={c}
            testID={`color-${c}`}
            accessibilityRole="button"
            accessibilityLabel={c}
            accessibilityState={{ selected: current === c }}
            onPress={() => onPick(c)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: TODO_COLOR_HEX[c],
            }}
          >
            {current === c ? (
              <Icon name="check" size={18} color={colors.onStatus} weight="semibold" />
            ) : null}
          </Pressable>
        ))}
      </View>
      <Button
        label="No colour"
        testID="color-none"
        variant="tinted"
        fullWidth
        disabled={!current}
        onPress={() => onPick(undefined)}
      />
    </Sheet>
  );
}

/** Long-press sheet: status, priority, due date and order for one row, in one place. */
function RowSheet({
  streams,
  menu,
  onMove,
  onStatus,
  onCyclePriority,
  onDue,
  onClose,
}: {
  streams: readonly Stream[];
  menu: { path: string; pos: number };
  onMove: (path: string, from: number, to: number) => void;
  onStatus: (path: string, index: number, status: TodoStatus) => void;
  onCyclePriority: (path: string, index: number) => void;
  onDue?: (path: string, index: number, item: TodoItem) => void;
  onClose: () => void;
}) {
  const { spacing } = useTheme();
  const rows = streams.find((s) => s.path === menu.path)?.rows ?? [];
  const row = rows[menu.pos];
  if (!row) return null;
  const go = (target: number) => {
    const to = rows[target]?.index;
    if (to !== undefined) onMove(menu.path, row.index, to);
    onClose();
  };
  const priority = row.item.priority ? PRIORITY_LABELS[row.item.priority] : 'None';
  return (
    <Sheet title={row.item.text} subtitle={streamName(menu.path)} onClose={onClose}>
      <View style={{ gap: spacing.sm }}>
        <SheetLabel>Status</SheetLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {actionsFor(row.item.status).map((s) => (
            <Chip
              key={s}
              testID={`row-status-${s}`}
              label={STATUS_LABEL[s]}
              icon={STATUS_ICON[s]}
              onPress={() => {
                onStatus(menu.path, row.index, s);
                onClose();
              }}
            />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            label={`Priority: ${priority}`}
            testID="row-priority"
            variant="tinted"
            fullWidth
            // Stays open: each tap steps to the next level, and the label shows where it landed.
            onPress={() => onCyclePriority(menu.path, row.index)}
          />
        </View>
        {onDue ? (
          <View style={{ flex: 1 }}>
            <Button
              label={row.item.dueDate ? 'Change due' : 'Set due'}
              testID="row-due"
              variant="tinted"
              fullWidth
              onPress={() => {
                onClose();
                onDue(menu.path, row.index, row.item);
              }}
            />
          </View>
        ) : null}
      </View>
      <View style={{ gap: spacing.sm }}>
        <SheetLabel>Order</SheetLabel>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {(
            [
              ['move-top', 'Top', 0, menu.pos === 0],
              ['move-up', 'Up', menu.pos - 1, menu.pos === 0],
              ['move-down', 'Down', menu.pos + 1, menu.pos >= rows.length - 1],
            ] as const
          ).map(([id, label, target, disabled]) => (
            <View key={id} style={{ flex: 1 }}>
              <Button
                label={label}
                testID={id}
                variant="tinted"
                fullWidth
                disabled={disabled}
                onPress={() => go(target)}
              />
            </View>
          ))}
        </View>
      </View>
    </Sheet>
  );
}
