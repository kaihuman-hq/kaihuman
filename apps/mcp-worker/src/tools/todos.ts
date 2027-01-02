/** Todo lists, their milestones, and the action log. */
import {
  addActionLogEntry,
  addMilestone,
  addTodoEntry,
  completeTodo,
  parseActionLog,
  parseRepeat,
  parseTodos,
  serializeActionLog,
  serializeTodos,
  setTodoDue,
  setTodoPriority,
  setTodoRepeat,
  splitInlineTags,
  type TodoData,
  type TodoDue,
  type TodoItem,
  type TodoRepeat,
  updateMilestone,
} from '@kaihuman/formats';
import { z } from 'zod';
import type { Clock } from '../clock.js';
import { indexOfId, logIds, todoIds, todoView } from '../entries.js';
import { ToolError } from '../errors.js';
import { slugify } from '../kinds.js';
import {
  clearable,
  DATE,
  FILE,
  ID,
  INBOX_FILE,
  LINE,
  required,
  TAGS,
  TEXT,
  TIME,
  type ToolContext,
  tool,
} from './toolkit.js';

const PRIORITY = z.enum(['high', 'super-high', 'ultra-high']);
const REPEAT = z
  .string()
  .max(60)
  .describe(
    'daily, weekdays, weekly, weekly:mon,thu, monthly:15, yearly:12-24, every 2 weeks, … Needs a due date.',
  );
const DUE_TIME = TIME.describe('Local time, needs a due date');

const toRepeat = (rule: string): TodoRepeat => {
  const repeat = parseRepeat(rule);
  if (!repeat) throw new ToolError(`“${rule}” is not a repeat rule. Try “weekly:mon,thu”.`);
  return repeat;
};

const milestoneIdFor = (data: TodoData, wanted: string): string => {
  const needle = wanted.trim().toLowerCase();
  const match = data.milestones.find(
    (m) => m.id.toLowerCase() === needle || m.name.toLowerCase() === needle,
  );
  if (!match) {
    const names = data.milestones.map((m) => m.name).join(', ') || 'none';
    throw new ToolError(`This list has no milestone “${wanted}”. It has: ${names}`);
  }
  return match.id;
};

const replaceItem = (data: TodoData, index: number, patch: Partial<TodoItem>): TodoData => ({
  ...data,
  items: data.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
});

const checkSchedule = (item: TodoItem): void => {
  if (item.repeat && !item.dueDate) throw new ToolError('A repeating todo needs a due date.');
};

const promptOf = (text: string) => ({
  lines: text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean),
});

/** The entry as `read_widget` shows it, so the agent can confirm it without another read. */
const viewAt = (data: TodoData, index: number, clock: Clock) =>
  todoView(data, data.items[index] as TodoItem, todoIds(data.items)[index] as string, clock);

export function registerTodoTools(ctx: ToolContext): void {
  const { workspace } = ctx;
  const { clock } = workspace;

  tool(
    ctx,
    'todo_add',
    'write',
    'Add a todo',
    'Adds a todo to a list, by default the inbox. Put dates in due_date, not in the text.',
    {
      file: INBOX_FILE,
      text: LINE,
      tags: TAGS.optional(),
      due_date: DATE.optional(),
      due_time: DUE_TIME.optional(),
      priority: PRIORITY.optional(),
      repeat: REPEAT.optional(),
      milestone: z.string().max(200).optional().describe('Name or id of a milestone in this list'),
      prompt: TEXT.optional().describe('An AI prompt or longer details kept with the todo'),
      position: z.enum(['top', 'end']).default('end'),
    },
    async (args) => {
      if (args.due_time && !args.due_date) throw new ToolError('A due time needs a due date.');
      const repeat = args.repeat ? toRepeat(args.repeat) : undefined;
      if (repeat && !args.due_date) throw new ToolError('A repeating todo needs a due date.');
      const due: TodoDue | undefined = args.due_date
        ? { date: args.due_date, ...(args.due_time && { time: args.due_time }) }
        : undefined;
      let todo: unknown;
      const saved = await workspace.edit('todos', args.file, 'add a todo', (content) => {
        const before = parseTodos(content);
        const text = addTodoEntry(
          content,
          {
            text: args.text,
            tags: args.tags,
            due,
            position: args.position,
            ...(args.milestone && { milestoneId: milestoneIdFor(before, args.milestone) }),
            ...(args.prompt?.trim() && { prompt: promptOf(args.prompt) }),
          },
          clock.now,
        );
        let data = parseTodos(text);
        const index = args.position === 'top' ? 0 : data.items.length - 1;
        const { id } = data.items[index] as TodoItem;
        if (args.priority) data = setTodoPriority(data, id, args.priority);
        if (repeat) data = setTodoRepeat(data, id, repeat);
        todo = viewAt(data, index, clock);
        return serializeTodos(data);
      });
      return { ...saved, todo };
    },
  );

  tool(
    ctx,
    'todo_update',
    'write',
    'Update a todo',
    'Changes a todo: finish it (status done), reschedule, retag, reprioritise, reword. Fields left out stay; null clears one. Finishing a repeating todo moves it to its next date.',
    {
      file: INBOX_FILE,
      id: ID,
      text: LINE.optional(),
      status: z.enum(['backlog', 'in-progress', 'done', 'rejected']).optional(),
      tags: TAGS.optional().describe('Replaces all tags'),
      due_date: clearable(DATE),
      due_time: clearable(DUE_TIME),
      priority: clearable(PRIORITY),
      repeat: clearable(REPEAT),
      milestone: clearable(z.string().max(200)),
      prompt: clearable(TEXT),
    },
    async (args) => {
      let todo: unknown;
      const saved = await workspace.edit('todos', args.file, 'update a todo', (content) => {
        let data = parseTodos(content);
        const index = indexOfId(todoIds(data.items), args.id);
        const item = data.items[index] as TodoItem;
        const patch: Partial<TodoItem> = { updatedAt: clock.now.getTime() };
        if (args.text !== undefined) {
          const { text, tags } = splitInlineTags(args.text);
          if (!text) throw new ToolError('The text is empty.');
          patch.text = text;
          if (!args.tags) patch.tags = [...new Set([...item.tags, ...tags])];
        }
        if (args.tags) patch.tags = [...new Set(args.tags)];
        if (args.priority !== undefined) patch.priority = args.priority ?? undefined;
        if (args.milestone !== undefined) {
          patch.milestoneId = args.milestone ? milestoneIdFor(data, args.milestone) : undefined;
        }
        if (args.prompt !== undefined) {
          // A linked prompt file is kept: this tool only edits the inline text.
          const refFile = item.prompt?.refFile;
          const lines = args.prompt ? promptOf(args.prompt).lines : [];
          patch.prompt =
            lines.length > 0 || refFile ? { lines, ...(refFile && { refFile }) } : undefined;
        }
        data = replaceItem(data, index, patch);
        if (args.due_date !== undefined || args.due_time !== undefined) {
          const date = args.due_date === undefined ? item.dueDate : args.due_date;
          const time = args.due_time === undefined ? item.dueTime : args.due_time;
          if (args.due_time && !date) throw new ToolError('A due time needs a due date.');
          data = setTodoDue(data, item.id, date ? { date, ...(time && { time }) } : undefined);
          // A todo without a date cannot repeat.
          if (!date && args.repeat === undefined) data = setTodoRepeat(data, item.id);
        }
        if (args.repeat !== undefined) {
          data = setTodoRepeat(data, item.id, args.repeat ? toRepeat(args.repeat) : undefined);
        }
        checkSchedule(data.items[index] as TodoItem);
        if (args.status === 'done') {
          // The next date of a repeating todo counts from the user's local day.
          data = completeTodo(data, item.id, clock.wall.getTime());
        } else if (args.status) {
          data = replaceItem(data, index, { status: args.status });
        }
        data = replaceItem(data, index, { updatedAt: clock.now.getTime() });
        todo = viewAt(data, index, clock);
        return serializeTodos(data);
      });
      return { ...saved, todo };
    },
  );

  tool(
    ctx,
    'milestone_save',
    'write',
    'Add or change a milestone',
    'Milestones group the todos of one list. Without id a new one is made.',
    {
      file: INBOX_FILE,
      id: ID.optional(),
      name: LINE.optional(),
      due_date: clearable(DATE),
    },
    async ({ file, id, name, due_date }) => {
      let milestone: unknown;
      const saved = await workspace.edit('todos', file, 'save a milestone', (content) => {
        const data = parseTodos(content);
        const due = due_date === undefined ? {} : { dueDate: due_date ?? undefined };
        let next: TodoData;
        let key = id;
        if (key) {
          indexOfId(
            data.milestones.map((m) => m.id),
            key,
          );
          next = updateMilestone(data, key, { ...(name && { name }), ...due });
        } else {
          const title = required(name, 'name');
          const base = slugify(title).replace(/\./g, '-').slice(0, 20) || 'ms';
          key = base;
          for (let n = 2; data.milestones.some((m) => m.id === key); n++) key = `${base}-${n}`;
          next = addMilestone(data, { id: key, name: title, ...due });
        }
        milestone = next.milestones.find((m) => m.id === key);
        return serializeTodos(next);
      });
      return { ...saved, milestone };
    },
  );

  tool(
    ctx,
    'action_log_add',
    'write',
    'Log an action',
    'Adds a line to an action log: something that was done, with the time it happened.',
    {
      file: INBOX_FILE,
      text: LINE,
      tags: TAGS.optional(),
      date: DATE.optional().describe('Left out: now'),
      time: TIME.optional(),
    },
    async ({ file, text, tags, date, time }) => {
      const at =
        date || time
          ? new Date(`${date ?? clock.today}T${time ?? clock.wall.toISOString().slice(11, 16)}:00Z`)
          : clock.wall;
      return workspace.edit('action_log', file, 'log an action', (content) =>
        addActionLogEntry(content, { description: text, tags }, at),
      );
    },
  );

  tool(
    ctx,
    'action_log_update',
    'write',
    'Reword a log line',
    'Replaces the text of a log line and keeps its time. Write tags as #tag in the text.',
    { file: FILE, id: ID, text: LINE },
    async ({ file, id, text }) =>
      workspace.edit('action_log', file, 'edit a log line', (content) => {
        const data = parseActionLog(content);
        const index = indexOfId(logIds(data.entries), id);
        return serializeActionLog({
          ...data,
          entries: data.entries.map((e, i) => (i === index ? { ...e, description: text } : e)),
        });
      }),
  );
}
