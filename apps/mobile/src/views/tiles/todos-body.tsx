import type { TodoDue, TodoRepeat, TodoStatus } from '@kaihuman/formats';
import { type ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, Share, View } from 'react-native';
import {
  addMilestoneTo,
  addTodoTask,
  deleteMilestone,
  editMilestone,
  filterByTag,
  migrateTodos,
  normalizeTag,
  promptFilePath,
  promptFileStem,
  promptText,
  setTodoDueAt,
  setTodoMilestoneAt,
  setTodoPromptAt,
  setTodoStatusAt,
  type TodoRow,
  type TodosView,
  todosView,
  toggleTodo,
} from '../../components/widgets/todos-tile.js';
import { dueBadge, retargetRepeat } from '../../screens/todo-due.js';
import { useTheme } from '../../theme/theme.js';
import { dayText } from '../../ui/format.js';
import {
  Badge,
  Button,
  Chip,
  ErrorBoundary,
  haptics,
  Icon,
  KeyboardLift,
  Switch,
  Text,
  TextField,
} from '../../ui/index.js';
import { DueEditor } from '../due-editor.js';
import { DueSheet } from '../due-sheet.js';
import type { AddFormProps, Ctx } from './bodies.js';
import { CheckCircle, EmptyLine, FormButtons, ItemRow, type RowAction, Rows } from './parts.js';

/** A bottom sheet that scrolls and lifts above the keyboard; tapping outside closes it. */
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors, spacing, shape } = useTheme();
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} visible>
      <KeyboardLift inModal>
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
        >
          {/* Swallows presses so taps inside the sheet do not dismiss it. */}
          <Pressable
            accessible={false}
            style={{
              backgroundColor: colors.surface,
              maxHeight: '85%',
              borderTopLeftRadius: shape.lg,
              borderTopRightRadius: shape.lg,
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
            >
              <Text variant="headline" numberOfLines={2} accessibilityRole="header">
                {title}
              </Text>
              <ErrorBoundary what="this sheet">{children}</ErrorBoundary>
              <Button label="Close" variant="plain" fullWidth onPress={onClose} />
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardLift>
    </Modal>
  );
}

const dirOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);

const Wrap = ({ children }: { children: ReactNode }) => {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>
  );
};

// ─── Add-task details ────────────────────────────────────────────────────────

interface Draft {
  tags: string[];
  newTag: string;
  milestoneId?: string;
  due?: TodoDue;
  repeat?: TodoRepeat;
  /** Create a prompt file beside the todos file and reference it from the task. */
  promptFile: boolean;
  promptName: string;
  openAfter: boolean;
}

const EMPTY_DRAFT: Draft = {
  tags: [],
  newTag: '',
  promptFile: false,
  promptName: '',
  openAfter: false,
};

/** Tags, milestone, due date and repeat for the task being typed, as on the web add form. */
function AddDetails({
  view,
  draft,
  setDraft,
  now,
  taskText,
  promptFiles,
}: {
  view: TodosView;
  draft: Draft;
  setDraft: (next: Draft) => void;
  now: Date;
  taskText: string;
  /** Where the prompt file would go; undefined when files cannot be created here. */
  promptFiles?: { dir: string; canOpen: boolean };
}) {
  const { spacing } = useTheme();
  const tags = [...new Set([...view.tags, ...draft.tags])].sort();
  const toggle = (tag: string) =>
    setDraft({
      ...draft,
      tags: draft.tags.includes(tag) ? draft.tags.filter((t) => t !== tag) : [...draft.tags, tag],
    });
  const addTag = () => {
    const tag = normalizeTag(draft.newTag);
    if (!tag) return;
    setDraft({
      ...draft,
      newTag: '',
      tags: draft.tags.includes(tag) ? draft.tags : [...draft.tags, tag],
    });
  };
  return (
    <View style={{ gap: spacing.md }} testID="todo-details">
      <View style={{ gap: spacing.sm }}>
        <Text variant="subheadline" tone="secondary">
          Tags
        </Text>
        {tags.length > 0 ? (
          <Wrap>
            {tags.map((tag) => (
              <Chip
                key={tag}
                label={`#${tag}`}
                selected={draft.tags.includes(tag)}
                accessibilityLabel={`Tag ${tag}`}
                onPress={() => toggle(tag)}
              />
            ))}
          </Wrap>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <TextField
              label="New tag"
              placeholder="new-tag"
              value={draft.newTag}
              onChangeText={(newTag) => setDraft({ ...draft, newTag })}
              returnKeyType="done"
              onSubmitEditing={addTag}
            />
          </View>
          <Button
            label="Add tag"
            variant="tinted"
            size="medium"
            disabled={!normalizeTag(draft.newTag)}
            onPress={addTag}
          />
        </View>
      </View>
      {view.milestones.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="subheadline" tone="secondary">
            Milestone
          </Text>
          <Wrap>
            <Chip
              label="None"
              selected={!draft.milestoneId}
              accessibilityLabel="No milestone"
              onPress={() => setDraft({ ...draft, milestoneId: undefined })}
            />
            {view.milestones.map((m) => (
              <Chip
                key={m.id}
                label={m.name}
                selected={draft.milestoneId === m.id}
                accessibilityLabel={`Milestone ${m.name}`}
                onPress={() => setDraft({ ...draft, milestoneId: m.id })}
              />
            ))}
          </Wrap>
        </View>
      ) : null}
      <DueEditor
        value={draft.due}
        onChange={(next) =>
          setDraft({
            ...draft,
            due: next,
            repeat:
              next && draft.repeat && draft.due
                ? retargetRepeat(draft.repeat, draft.due.date, next.date)
                : undefined,
          })
        }
        {...(draft.repeat && { repeat: draft.repeat })}
        onRepeatChange={(repeat) => setDraft({ ...draft, repeat })}
        now={now}
      />
      {promptFiles ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text variant="body" style={{ flex: 1 }}>
              Create prompt file
            </Text>
            <Switch
              testID="prompt-file-toggle"
              accessibilityLabel="Create prompt file"
              value={draft.promptFile}
              onValueChange={(on) =>
                setDraft({
                  ...draft,
                  promptFile: on,
                  promptName: draft.promptName || (on ? promptFileStem(taskText) : ''),
                })
              }
            />
          </View>
          {draft.promptFile ? (
            <>
              <TextField
                label="Prompt file name"
                placeholder="prompt.md"
                value={draft.promptName}
                onChangeText={(promptName) => setDraft({ ...draft, promptName })}
                helper={`Full path: ${promptFilePath(`${promptFiles.dir}x`, draft.promptName || 'prompt')}`}
              />
              {promptFiles.canOpen ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="body" style={{ flex: 1 }}>
                    Open it afterwards
                  </Text>
                  <Switch
                    testID="prompt-open-toggle"
                    accessibilityLabel="Open it afterwards"
                    value={draft.openAfter}
                    onValueChange={(openAfter) => setDraft({ ...draft, openAfter })}
                  />
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

// ─── Milestone manager ───────────────────────────────────────────────────────

function MilestoneSheet({
  view,
  ctx,
  onClose,
}: {
  view: TodosView;
  ctx: Ctx;
  onClose: () => void;
}) {
  const { spacing } = useTheme();
  const [name, setName] = useState('');
  const [date, setDate] = useState<string | undefined>();
  const [editing, setEditing] = useState<string | null>(null);
  const [rename, setRename] = useState('');
  const today = ctx.now.toISOString().slice(0, 10);

  const add = () => {
    if (ctx.apply(addMilestoneTo(ctx.content, name, date, ctx.now))) {
      haptics.success();
      setName('');
      setDate(undefined);
    } else haptics.error();
  };
  return (
    <Sheet title="Milestones" onClose={onClose}>
      {view.milestones.length === 0 ? <EmptyLine>No milestones yet.</EmptyLine> : null}
      {view.milestones.map((m) => (
        <View key={m.id} style={{ gap: spacing.sm }} testID={`milestone-${m.id}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Text variant="body">{m.name}</Text>
              <Text
                variant="footnote"
                tone={m.dueDate && m.dueDate < today ? 'danger' : 'secondary'}
              >
                {m.dueDate ? dayText(m.dueDate, ctx.now) : 'No date'}
              </Text>
            </View>
            <Button
              label={editing === m.id ? 'Done' : 'Edit'}
              variant="tinted"
              size="small"
              accessibilityLabel={`${editing === m.id ? 'Finish editing' : 'Edit'} ${m.name}`}
              onPress={() => {
                setEditing(editing === m.id ? null : m.id);
                setRename(m.name);
              }}
            />
            <Button
              label="Delete"
              variant="plain"
              size="small"
              accessibilityLabel={`Delete ${m.name}`}
              onPress={() => {
                if (ctx.apply(deleteMilestone(ctx.content, m.id))) haptics.success();
              }}
            />
          </View>
          {editing === m.id ? (
            <View style={{ gap: spacing.sm }}>
              <TextField
                label="Milestone name"
                value={rename}
                onChangeText={setRename}
                autoCapitalize="sentences"
                returnKeyType="done"
                onSubmitEditing={() =>
                  ctx.apply(editMilestone(ctx.content, m.id, { name: rename }))
                }
              />
              <Button
                label="Rename"
                variant="tinted"
                size="medium"
                disabled={!rename.trim() || rename.trim() === m.name}
                onPress={() => ctx.apply(editMilestone(ctx.content, m.id, { name: rename }))}
              />
              <DueEditor
                dateOnly
                value={m.dueDate ? { date: m.dueDate } : undefined}
                onChange={(due) =>
                  ctx.apply(editMilestone(ctx.content, m.id, { dueDate: due?.date ?? null }))
                }
                now={ctx.now}
              />
            </View>
          ) : null}
        </View>
      ))}
      <View style={{ gap: spacing.sm }}>
        <TextField
          label="New milestone"
          placeholder="Name"
          value={name}
          onChangeText={setName}
          autoCapitalize="sentences"
          returnKeyType="done"
          onSubmitEditing={add}
        />
        <DueEditor
          dateOnly
          value={date ? { date } : undefined}
          onChange={(due) => setDate(due?.date)}
          now={ctx.now}
        />
        <Button label="Add milestone" disabled={!name.trim()} fullWidth onPress={add} />
      </View>
    </Sheet>
  );
}

// ─── Per-task sheets ─────────────────────────────────────────────────────────

function MilestonePickSheet({
  row,
  view,
  ctx,
  onClose,
}: {
  row: TodoRow;
  view: TodosView;
  ctx: Ctx;
  onClose: () => void;
}) {
  const pick = (id: string | undefined) => {
    if (ctx.apply(setTodoMilestoneAt(ctx.content, row.index, id))) onClose();
  };
  return (
    <Sheet title={`Milestone: ${row.text}`} onClose={onClose}>
      <Button
        label="No milestone"
        variant={row.milestoneId ? 'tinted' : 'filled'}
        fullWidth
        onPress={() => pick(undefined)}
      />
      {view.milestones.map((m) => (
        <Button
          key={m.id}
          label={m.dueDate ? `${m.name} (${dayText(m.dueDate, ctx.now)})` : m.name}
          variant={row.milestoneId === m.id ? 'filled' : 'tinted'}
          fullWidth
          onPress={() => pick(m.id)}
        />
      ))}
      {view.milestones.length === 0 ? (
        <EmptyLine>Add a milestone first, from the Milestones button.</EmptyLine>
      ) : null}
    </Sheet>
  );
}

/** The task's AI prompt: edit its lines and reference file, and share it to another app. */
function PromptSheet({ row, ctx, onClose }: { row: TodoRow; ctx: Ctx; onClose: () => void }) {
  const [text, setText] = useState((row.prompt?.lines ?? []).join('\n'));
  const [ref, setRef] = useState(row.prompt?.refFile ?? '');
  const draft = promptText({
    lines: text.split('\n').filter((l) => l.trim()),
    ...(ref.trim() && { refFile: ref.trim() }),
  });
  return (
    <Sheet title={`AI prompt: ${row.text}`} onClose={onClose}>
      <TextField
        label="Prompt"
        placeholder="Write the AI prompt here..."
        value={text}
        onChangeText={setText}
        multiline
        autoCapitalize="sentences"
      />
      <TextField
        label="Reference file"
        placeholder="path/to/prompts.md (optional)"
        value={ref}
        onChangeText={setRef}
      />
      <Button
        label="Save prompt"
        fullWidth
        onPress={() => {
          if (ctx.apply(setTodoPromptAt(ctx.content, row.index, text, ref))) {
            haptics.success();
            onClose();
          }
        }}
      />
      <Button
        label="Copy or share"
        icon="share"
        variant="tinted"
        fullWidth
        disabled={!draft}
        onPress={() => void Share.share({ message: draft })}
      />
    </Sheet>
  );
}

type Open = { kind: 'milestones' } | { kind: 'milestone' | 'prompt' | 'due'; index: number } | null;

const NEXT_ACTIONS: Record<TodoStatus, readonly { status: TodoStatus; label: string }[]> = {
  backlog: [
    { status: 'in-progress', label: 'Start' },
    { status: 'done', label: 'Mark done' },
    { status: 'rejected', label: 'Reject' },
  ],
  'in-progress': [
    { status: 'backlog', label: 'Back to backlog' },
    { status: 'done', label: 'Mark done' },
    { status: 'rejected', label: 'Reject' },
  ],
  done: [{ status: 'backlog', label: 'Reopen' }],
  rejected: [{ status: 'backlog', label: 'Reopen' }],
};

/** The tile's ＋ sheet: task text plus the web form's tags, milestone, due, repeat and prompt file. */
export function TodoAddForm({ ctx, onDone }: AddFormProps) {
  const [text, setText] = useState('');
  const [details, setDetails] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [fileError, setFileError] = useState<string | null>(null);
  const view = todosView(ctx.content, ctx.now, Number.POSITIVE_INFINITY);
  const promptFiles =
    ctx.path && ctx.createFile
      ? { dir: dirOf(ctx.path), canOpen: Boolean(ctx.openFile) }
      : undefined;
  // Stays open when the prompt file fails, so the error is still on screen.
  const createPromptFile = async (file: string, openAfter: boolean) => {
    try {
      setFileError(null);
      await ctx.createFile?.(file, '');
      onDone();
      if (openAfter) ctx.openFile?.(file);
    } catch (e) {
      setFileError(`Could not create ${file}: ${e instanceof Error ? e.message : 'failed'}`);
    }
  };
  const add = () => {
    const pending = normalizeTag(draft.newTag);
    const tags = pending ? [...draft.tags, pending] : draft.tags;
    const promptFile =
      promptFiles && draft.promptFile
        ? promptFilePath(ctx.path ?? '', draft.promptName)
        : undefined;
    const result = addTodoTask(ctx.content, text, ctx.now, tags, {
      ...(promptFile && { promptFile }),
      ...(draft.milestoneId && { milestoneId: draft.milestoneId }),
      ...(draft.due && { due: draft.due }),
      ...(draft.repeat && { repeat: draft.repeat }),
    });
    if (ctx.apply(result)) {
      haptics.success();
      if (promptFile) void createPromptFile(promptFile, draft.openAfter);
      else onDone();
    } else haptics.error();
  };
  return (
    <>
      <TextField
        label="New task"
        placeholder="What needs doing?"
        value={text}
        onChangeText={setText}
        autoCapitalize="sentences"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={add}
      />
      <Button
        label={details ? 'Hide details' : 'Details: tags, milestone, due, repeat'}
        icon={details ? 'chevronDown' : 'chevronRight'}
        variant="plain"
        size="small"
        testID="todo-details-toggle"
        onPress={() => setDetails(!details)}
      />
      {details ? (
        <AddDetails
          view={view}
          draft={draft}
          setDraft={setDraft}
          now={ctx.now}
          taskText={text}
          promptFiles={promptFiles}
        />
      ) : null}
      {fileError ? (
        <Text variant="footnote" tone="danger" accessibilityRole="summary">
          {fileError}
        </Text>
      ) : null}
      <FormButtons saveLabel="Add task" onSave={add} onCancel={onDone} disabled={!text.trim()} />
    </>
  );
}

export function Todos({ view: initial, ctx }: { view: TodosView; ctx: Ctx }) {
  const { colors } = useTheme();
  const [tag, setTag] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<Open>(null);

  const view = showAll ? todosView(ctx.content, ctx.now, Number.POSITIVE_INFINITY) : initial;
  const activeTag = tag && view.tags.includes(tag) ? tag : null;
  const rows = filterByTag(view.rows, activeTag);
  const target =
    open && open.kind !== 'milestones' ? view.rows.find((r) => r.index === open.index) : undefined;

  const actionsFor = (r: TodoRow): RowAction[] => [
    ...NEXT_ACTIONS[r.status].map((a) => ({
      label: a.label,
      onPress: () => {
        if (ctx.apply(setTodoStatusAt(ctx.content, r.index, a.status, ctx.now))) haptics.light();
      },
    })),
    { label: 'Milestone…', onPress: () => setOpen({ kind: 'milestone', index: r.index }) },
    { label: 'Due date…', onPress: () => setOpen({ kind: 'due', index: r.index }) },
    {
      label: r.prompt ? 'AI prompt…' : 'Add AI prompt…',
      onPress: () => setOpen({ kind: 'prompt', index: r.index }),
    },
  ];

  return (
    <>
      {view.legacy ? (
        <Button
          label="Migrate to the new format"
          icon="warning"
          variant="tinted"
          size="small"
          onPress={() => {
            if (ctx.apply(migrateTodos(ctx.content))) haptics.success();
          }}
        />
      ) : null}
      {view.tags.length > 0 ? (
        <Wrap>
          <Chip
            label="All"
            selected={!activeTag}
            accessibilityLabel="All tags"
            onPress={() => setTag(null)}
          />
          {view.tags.map((t) => (
            <Chip
              key={t}
              label={`#${t}`}
              selected={activeTag === t}
              accessibilityLabel={`Filter ${t}`}
              onPress={() => setTag(activeTag === t ? null : t)}
            />
          ))}
        </Wrap>
      ) : null}
      {rows.length === 0 ? (
        <EmptyLine>
          {activeTag ? `Nothing tagged #${activeTag}.` : 'All clear. Nothing to do.'}
        </EmptyLine>
      ) : (
        <Rows>
          {rows.map((r) => {
            const done = r.status === 'done' || r.status === 'rejected';
            const due = dueBadge(r, ctx.now);
            const subtitle = [
              r.status === 'in-progress'
                ? 'In progress'
                : r.status === 'rejected'
                  ? 'Rejected'
                  : '',
              r.milestone ? `!${r.milestone}` : '',
              ...r.tags.map((t) => `#${t}`),
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <ItemRow
                key={r.id}
                meta={
                  due || r.prompt ? (
                    <>
                      {r.prompt ? (
                        <Icon
                          name="prompt"
                          size={14}
                          color={colors.secondaryLabel}
                          accessibilityLabel="Has AI prompt"
                        />
                      ) : null}
                      {due?.repeat ? (
                        <Icon
                          name="repeat"
                          size={14}
                          color={colors.secondaryLabel}
                          accessibilityLabel={`Repeats ${due.repeat}`}
                        />
                      ) : null}
                      {due ? <Badge tone={due.tone} label={due.label} /> : null}
                    </>
                  ) : undefined
                }
                testID={`todo-${r.index}`}
                role="checkbox"
                checked={done}
                title={r.text}
                done={done}
                subtitle={subtitle || undefined}
                leading={<CheckCircle on={done} />}
                actions={actionsFor(r)}
                onPress={() => {
                  if (ctx.apply(toggleTodo(ctx.content, r.index, ctx.now))) {
                    if (done) haptics.light();
                    else haptics.success();
                  }
                }}
              />
            );
          })}
        </Rows>
      )}
      <Wrap>
        <Button
          label={`Milestones${view.milestones.length > 0 ? ` (${view.milestones.length})` : ''}`}
          icon="flag"
          variant="tinted"
          size="small"
          testID="todo-milestones"
          onPress={() => setOpen({ kind: 'milestones' })}
        />
        {showAll || initial.hiddenCount > 0 ? (
          <Button
            label={showAll ? 'Hide older completed' : `Show ${initial.hiddenCount} older completed`}
            variant="plain"
            size="small"
            testID="todo-show-all"
            onPress={() => setShowAll(!showAll)}
          />
        ) : null}
      </Wrap>

      {open?.kind === 'milestones' ? (
        <MilestoneSheet view={view} ctx={ctx} onClose={() => setOpen(null)} />
      ) : null}
      {target && open?.kind === 'milestone' ? (
        <MilestonePickSheet row={target} view={view} ctx={ctx} onClose={() => setOpen(null)} />
      ) : null}
      {target && open?.kind === 'prompt' ? (
        <PromptSheet row={target} ctx={ctx} onClose={() => setOpen(null)} />
      ) : null}
      {target && open?.kind === 'due' ? (
        <DueSheet
          title={target.text}
          current={
            target.dueDate
              ? { date: target.dueDate, ...(target.dueTime && { time: target.dueTime }) }
              : undefined
          }
          {...(target.repeat && { currentRepeat: target.repeat })}
          now={ctx.now}
          onSelect={(due, repeat) => {
            if (ctx.apply(setTodoDueAt(ctx.content, target.index, due, repeat))) setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
