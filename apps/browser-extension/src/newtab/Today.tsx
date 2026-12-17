/**
 * The start page's view of the repo's own data — what is coming up, what is in progress, the
 * trackers, the read-later queue and the world clocks. Everything here is drawn from the summary
 * the worker builds out of its hourly cache, so a new tab costs no GitHub request.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Theme } from '../background/ai/digest';
import { availability } from '../background/ai/model';
import { readAiSettings } from '../background/ai/settings';
import { EVENTS_HORIZON_DAYS, HABIT_WEEK_DAYS, type TodaySummary } from '../background/today';
import { Button, Card, Chip, EmptyLine, IconButton, Row, SectionHead } from '../components/atoms';
import { send } from '../palette/port';

const pad = (value: number) => String(value).padStart(2, '0');

const secondsSince = (since: string, now: Date) => {
  const [h = 0, m = 0] = since.split(':').map(Number);
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  return Math.max(0, nowSeconds - (h * 3600 + m * 60));
};

/** `2h 05m`, with the seconds while the timer runs so it is seen to tick. */
const formatWorked = (seconds: number, running: boolean) =>
  `${Math.floor(seconds / 3600)}h ${pad(Math.floor((seconds % 3600) / 60))}m${
    running ? ` ${pad(seconds % 60)}s` : ''
  }`;

/** `2.5 h`: one decimal, none when whole. */
const hoursLabel = (minutes: number) => `${Number((minutes / 60).toFixed(1))} h`;

const whenLabel = (daysUntil: number) =>
  daysUntil === 0 ? 'today' : daysUntil === 1 ? 'tomorrow' : `in ${daysUntil} days`;

/** The ISO 8601 week: weeks start on Monday, and week 1 holds the year's first Thursday. */
export function isoWeek(date: Date): number {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  // The Thursday of the same week decides which year the week belongs to.
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  return Math.ceil(((day.getTime() - yearStart) / 86_400_000 + 1) / 7);
}

/** `Wed 30 Sept · W40` — assembled from parts, since browsers disagree on a comma after the day. */
export const dateLine = (now: Date) => {
  const part = (options: Intl.DateTimeFormatOptions) => now.toLocaleDateString('en-GB', options);
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${part({ month: 'short' })} · W${isoWeek(now)}`;
};

/** "just now", "12m ago", "3h ago" — how old the page's data is, at a glance. */
function syncedLabel(syncedAt: number | null, now: number): string {
  if (syncedAt === null) return 'not synced yet';
  const minutes = Math.floor((now - syncedAt) / 60_000);
  if (minutes < 1) return 'synced just now';
  if (minutes < 60) return `synced ${minutes}m ago`;
  return `synced ${Math.floor(minutes / 60)}h ago`;
}

const timeIn = (zone: string, now: Date) => {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: zone,
    }).format(now);
  } catch {
    // A zone the browser does not know — typed by hand into the file.
    return '--:--';
  }
};

export function SyncStatus(props: {
  syncedAt: number | null;
  pendingOpens: number;
  syncing: boolean;
  error: string | null;
  now: Date;
  onSync: () => void;
}) {
  const { syncedAt, pendingOpens, syncing, error, now, onSync } = props;
  const pending =
    pendingOpens > 0 ? ` · ${pendingOpens} open${pendingOpens === 1 ? '' : 's'} to push` : '';
  return (
    <span class="flex items-center gap-1.5 text-nt-meta text-[var(--k-mut)]">
      {error ? (
        <span class="text-[var(--k-bad)]" title={error}>
          sync failed
        </span>
      ) : (
        <span title={syncedAt ? new Date(syncedAt).toLocaleString() : undefined}>
          {syncedLabel(syncedAt, now.getTime())}
          {pending}
        </span>
      )}
      <Button
        kind="ghost"
        size="sm"
        onClick={onSync}
        disabled={syncing}
        title="Fetch from GitHub and push counted opens now"
      >
        {syncing ? 'syncing…' : 'sync'}
      </Button>
    </span>
  );
}

export function Clocks({ clocks, now }: { clocks: TodaySummary['clocks']; now: Date }) {
  if (clocks.length === 0) return null;
  return (
    <ul aria-label="World clocks" class="flex flex-wrap items-baseline gap-x-5 gap-y-1">
      {clocks.map((clock) => (
        <li
          key={`${clock.zone}:${clock.label}`}
          title={clock.zone}
          class="flex items-baseline gap-2"
        >
          <span class="text-nt-meta text-[var(--k-mut)]">{clock.label}</span>{' '}
          <span class="text-nt-body tabular-nums">{timeIn(clock.zone, now)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The one thing to focus on, as the worker's model last put it; nothing when none is cached. */
export function FocusLine(props: { focus: string | undefined }) {
  if (!props.focus) return null;
  return (
    <div class="flex flex-col gap-1">
      <span class="text-nt-meta text-[var(--k-mut)]">Focus</span>
      <p data-testid="focus-line" class="m-0 text-nt-headline text-[var(--k-fg)]">
        {props.focus}
      </p>
    </div>
  );
}

/** What is in progress, what is overdue, and today's working time. */
export function Doing(props: {
  today: TodaySummary;
  now: Date;
  /** The path being committed, so its button waits; one write at a time keeps shas in order. */
  busyPath: string | null;
  onOpenFile: (path: string) => void;
  onToggleTimer: (path: string) => void;
}) {
  const { today, now, busyPath, onOpenFile } = props;
  const { inProgress, overdue, inbox, timers, business } = today;
  const tasks = overdue.length > 0 || inProgress.length > 0;
  if (!tasks && timers.length === 0 && inbox.count === 0 && !business) return null;

  const dot = (
    <span
      aria-hidden="true"
      class="mr-2 inline-block size-1.5 rounded-full align-middle"
      style={{ background: 'var(--k-ring-mid)' }}
    />
  );
  return (
    <Card as="section" class="flex flex-col gap-3 [&>[data-kind=section-head]]:mb-0">
      <SectionHead
        title="Doing"
        meta={
          inbox.count > 0 && (
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 text-inherit hover:text-[var(--k-fg)]"
              onClick={() => onOpenFile(inbox.path)}
              title={inbox.path}
            >
              {inbox.count} in the inbox
            </button>
          )
        }
      />
      {tasks && (
        <ul class="m-0 -mx-2 flex list-none flex-col gap-0.5 p-0">
          {overdue.map((todo) => (
            <li key={`overdue:${todo.path}:${todo.text}`} class="flex min-w-0">
              <Row
                title={
                  <>
                    {dot}
                    {todo.text}
                  </>
                }
                hint={`${todo.milestone} is overdue — ${todo.path}`}
                right={<Chip kind="warn">overdue</Chip>}
                onClick={() => onOpenFile(todo.path)}
              />
            </li>
          ))}
          {inProgress.map((todo) => (
            <li key={`doing:${todo.path}:${todo.text}`} class="flex min-w-0">
              <Row
                title={
                  <>
                    {dot}
                    {todo.text}
                  </>
                }
                hint={todo.path}
                onClick={() => onOpenFile(todo.path)}
              />
            </li>
          ))}
        </ul>
      )}
      {business && (
        <p data-testid="business-today" class="m-0 text-nt-body text-[var(--k-mut)]">
          Business today: {hoursLabel(business.minutesToday)}
          {business.running && ` · timer running for ${business.running.client}`}
        </p>
      )}
      {timers.map((timer) => {
        const seconds =
          timer.closedMinutes * 60 +
          (timer.running && timer.runningSince ? secondsSince(timer.runningSince, now) : 0);
        return (
          <div
            key={timer.path}
            data-running={timer.running ? 'true' : undefined}
            class="flex items-center justify-between gap-3 pt-3"
          >
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="truncate text-nt-meta text-[var(--k-mut)]">{timer.name} today</span>
              <span class="flex items-center gap-2 text-nt-title tabular-nums text-[var(--k-fg)]">
                {timer.running && (
                  <span
                    aria-hidden="true"
                    class="inline-block size-2 shrink-0 rounded-full"
                    style={{ background: 'var(--k-ok)' }}
                  />
                )}
                {busyPath === timer.path ? 'Saving…' : formatWorked(seconds, timer.running)}
              </span>
            </div>
            <Button
              size="sm"
              onClick={() => props.onToggleTimer(timer.path)}
              disabled={busyPath !== null}
              aria-pressed={timer.running}
              title={timer.running ? `Clock out of ${timer.name}` : `Clock in to ${timer.name}`}
            >
              {timer.running ? 'Stop' : 'Start'}
            </Button>
          </div>
        );
      })}
    </Card>
  );
}

type Upcoming =
  | { kind: 'event'; daysUntil: number; event: TodaySummary['events'][number] }
  | { kind: 'milestone'; daysUntil: number; milestone: NonNullable<TodaySummary['milestone']> };

/** Events and the milestone in one list, soonest first; ties keep events ahead of the milestone. */
export const upcomingOf = ({ events, milestone }: TodaySummary): Upcoming[] =>
  [
    ...events.map((event): Upcoming => ({ kind: 'event', daysUntil: event.daysUntil, event })),
    ...(milestone
      ? [{ kind: 'milestone', daysUntil: milestone.daysUntil, milestone } as Upcoming]
      : []),
  ].sort((a, b) => a.daysUntil - b.daysUntil);

export function ComingUp(props: { today: TodaySummary; onOpenFile: (path: string) => void }) {
  const { events, milestone } = props.today;
  const { onOpenFile } = props;
  const upcoming = upcomingOf(props.today);
  return (
    <Card as="section" class="flex flex-col gap-3 [&>[data-kind=section-head]]:mb-0">
      <SectionHead title="Coming up" />
      {events.length === 0 && !milestone ? (
        <EmptyLine>Nothing in the next {EVENTS_HORIZON_DAYS} days.</EmptyLine>
      ) : (
        <ul class="m-0 -mx-2 flex list-none flex-col gap-0.5 p-0">
          {upcoming.map((item) =>
            item.kind === 'event' ? (
              <li
                key={`${item.event.path}:${item.event.name}:${item.event.date}`}
                class="flex min-w-0"
              >
                <Row
                  title={
                    item.event.type === 'birthday'
                      ? `${item.event.name}'s birthday`
                      : item.event.name
                  }
                  hint={`${item.event.name} — ${item.event.date}`}
                  right={whenLabel(item.daysUntil)}
                  onClick={() => onOpenFile(item.event.path)}
                />
              </li>
            ) : (
              <li key={`milestone:${item.milestone.path}`} class="flex min-w-0">
                <Row
                  title={`◆ ${item.milestone.name}`}
                  meta={`${item.milestone.open} open`}
                  hint={`Milestone due ${item.milestone.dueDate}`}
                  right={whenLabel(item.daysUntil)}
                  onClick={() => onOpenFile(item.milestone.path)}
                />
              </li>
            ),
          )}
        </ul>
      )}
    </Card>
  );
}

export function Trackers(props: {
  today: TodaySummary;
  busyPath: string | null;
  onCheckIn: (path: string) => void;
}) {
  const { habits } = props.today;
  const { busyPath } = props;
  if (habits.length === 0) return null;
  return (
    <Card as="section" class="flex flex-col gap-3 [&>[data-kind=section-head]]:mb-0">
      <SectionHead title="Trackers" />
      <ul aria-label="Trackers" class="m-0 -mx-2 flex list-none flex-col gap-0.5 p-0">
        {habits.map((habit) => {
          const reached = habit.week.filter(Boolean).length;
          return (
            <li key={habit.path} class="flex min-w-0">
              <Row
                title={<span title={habit.name}>{habit.name}</span>}
                right={
                  <>
                    {habit.atRisk && <Chip kind="warn">at risk</Chip>}
                    <span
                      role="img"
                      aria-label={`${reached} of the last ${HABIT_WEEK_DAYS} days`}
                      title={`${reached} of the last ${HABIT_WEEK_DAYS} days`}
                      class="flex gap-[3px]"
                    >
                      {habit.week.map((done, index) => (
                        <span
                          // The strip is positional — the oldest day on the left, today on the right.
                          key={index}
                          class="h-3 w-1.5 rounded-full"
                          style={{ background: done ? 'var(--k-data-3)' : 'var(--k-data-0)' }}
                        />
                      ))}
                    </span>
                    <span class="w-[36px] text-right">
                      {busyPath === habit.path ? '…' : `${habit.streak}d`}
                    </span>
                    {/* The console's habit files have no undo, so a tick stays for the day. */}
                    <button
                      type="button"
                      onClick={() => props.onCheckIn(habit.path)}
                      disabled={habit.checkedToday || busyPath !== null}
                      aria-pressed={habit.checkedToday}
                      aria-label={
                        habit.checkedToday
                          ? `${habit.name} is done for today`
                          : `Check in ${habit.name} for today`
                      }
                      title={habit.checkedToday ? 'Done for today' : 'Mark today'}
                      class="size-[18px] shrink-0 cursor-pointer rounded-full border border-[var(--k-line2)] disabled:cursor-default"
                      style={{ background: habit.checkedToday ? 'var(--k-ok)' : 'transparent' }}
                    />
                  </>
                }
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Ideas gone quiet, offered back: a click opens the palette's `>id` search on the title. */
export function Resurface(props: { today: TodaySummary; onOpenIdea: (title: string) => void }) {
  const { resurface } = props.today;
  if (resurface.length === 0) return null;
  return (
    <Card as="section" class="flex flex-col gap-3 [&>[data-kind=section-head]]:mb-0">
      <SectionHead title="Resurface" />
      <ul aria-label="Resurface" class="m-0 -mx-2 flex list-none flex-col gap-0.5 p-0">
        {resurface.map((idea) => (
          <li
            key={idea.path}
            class="flex min-w-0"
            title={`${idea.status} since ${idea.lastActivity}`}
          >
            <Row
              title={idea.title}
              right={idea.lastActivity}
              onClick={() => props.onOpenIdea(idea.title)}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ReadLater(props: {
  today: TodaySummary;
  busyPath: string | null;
  onOpenUrl: (url: string) => void;
  onReadDone: (path: string, id: string) => void;
}) {
  const { readLater, unreadCount, readLaterReasons, archive } = props.today;
  const { busyPath, onOpenUrl } = props;
  return (
    <section class="flex flex-col gap-3 [&>[data-kind=section-head]]:mb-0">
      <SectionHead title="Read later" meta={`${unreadCount} unread`} />
      {readLater.length === 0 ? (
        <EmptyLine>Nothing saved yet</EmptyLine>
      ) : (
        <ul aria-label="Read later" class="flex flex-col gap-0.5">
          {readLater.map((item) => {
            const reason = readLaterReasons[item.id];
            const saved = [
              item.createdAt > 0 && `saved ${new Date(item.createdAt).toLocaleDateString('en-US')}`,
              item.readMinutes ? `${item.readMinutes} min` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <li key={item.id} class="flex items-center gap-1">
                <div class="flex-1 min-w-0">
                  <Row
                    title={item.name}
                    body={[reason, item.summary].filter(Boolean).join(' · ') || undefined}
                    meta={saved || undefined}
                    hint={item.url}
                    onClick={() => onOpenUrl(item.url)}
                  />
                </div>
                {archive.includes(item.id) && (
                  <Button
                    kind="ghost"
                    size="sm"
                    onClick={() => props.onReadDone(item.path, item.id)}
                    disabled={busyPath !== null}
                    aria-label={`Archive ${item.name}`}
                    title="Unread for over two months: mark as read"
                  >
                    Archive?
                  </Button>
                )}
                <Button
                  kind="ghost"
                  size="sm"
                  onClick={() => props.onReadDone(item.path, item.id)}
                  disabled={busyPath !== null}
                  aria-label={`Mark ${item.name} as read`}
                  title="Mark as read"
                >
                  {busyPath === `${item.path}#${item.id}` ? '…' : '✓ read'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** "just now", "12m ago", "3h ago", "2d ago" — how long a braindump has been waiting. */
export function ageLabel(since: number, now: Date): string {
  const minutes = Math.floor((now.getTime() - since) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / (24 * 60))}d ago`;
}

/** The lines after the title, for the collapsed row. */
const preview = (text: string, title: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line, index) => index > 0 || !line.includes(title.replace(/…$/, '')))
    .slice(0, 2)
    .join(' · ');

/**
 * Braindumps typed in the desktop's braindump window, waiting to be dealt with. A row opens to the
 * whole text; deleting one is how it is done with (git history keeps it). Delete asks once more
 * before it goes.
 */
export function Braindumps(props: {
  today: TodaySummary;
  now: Date;
  busyPath: string | null;
  onOpenFile: (path: string) => void;
  onDelete: (path: string, sha: string) => void;
  /** Puts a theme's todo into the capture box. */
  onMakeTodo: (text: string) => void;
  /** Saves a theme as a seed idea; rejects with the reason it could not. */
  onMakeIdea: (title: string) => Promise<void>;
}) {
  const { braindumps, braindumpCount } = props.today;
  const { busyPath } = props;
  const [open, setOpen] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [canDigest, setCanDigest] = useState(false);
  const [themes, setThemes] = useState<Theme[] | null>(null);
  const [digesting, setDigesting] = useState(false);
  const [madeIdeas, setMadeIdeas] = useState<string[]>([]);
  const [digestError, setDigestError] = useState<string | null>(null);

  // The button exists only when a digest can be made: the model is ready and the switch is on.
  useEffect(() => {
    void Promise.all([availability('prompt'), readAiSettings()]).then(
      ([state, settings]) => setCanDigest(state === 'available' && settings.newTab),
      () => setCanDigest(false),
    );
  }, []);

  const digest = async () => {
    setDigesting(true);
    setDigestError(null);
    try {
      const response = await send({ type: 'BRAINDUMP_DIGEST' });
      const found: Theme[] = Array.isArray(response?.themes) ? response.themes : [];
      setThemes(found);
      setMadeIdeas([]);
      if (!found.length) setDigestError('No themes found.');
    } catch (e) {
      setDigestError(e instanceof Error ? e.message : 'The digest failed.');
    } finally {
      setDigesting(false);
    }
  };

  const makeIdea = async (title: string) => {
    setDigestError(null);
    try {
      await props.onMakeIdea(title);
      setMadeIdeas((made) => [...made, title]);
    } catch (e) {
      setDigestError(e instanceof Error ? e.message : 'Could not save the idea.');
    }
  };

  return (
    <section class="flex flex-col gap-3 [&>[data-kind=section-head]]:mb-0">
      <SectionHead
        title="Braindumps"
        meta={
          <>
            {braindumpCount > braindumps.length
              ? `${braindumps.length} of ${braindumpCount}`
              : undefined}
            {canDigest && braindumps.length > 0 && (
              <button
                type="button"
                disabled={digesting}
                onClick={() => void digest()}
                class="ml-3 text-[var(--k-fg2)] hover:text-[var(--k-fg)] disabled:opacity-50"
              >
                {digesting ? 'Digesting…' : 'Digest'}
              </button>
            )}
          </>
        }
      />
      {digestError && <p class="text-[12px] text-nt-prod">{digestError}</p>}
      {themes && themes.length > 0 && (
        <ul aria-label="Themes" class="flex flex-col gap-[10px]">
          {themes.map((theme) => (
            <li
              key={theme.title}
              class="flex flex-col gap-1 rounded-[14px] border border-[var(--k-line2)] px-[14px] py-3"
            >
              <span class="text-[14px]">{theme.title}</span>
              <span class="text-[12px] text-nt-muted">
                {theme.todo} · {theme.ids.length} {theme.ids.length === 1 ? 'dump' : 'dumps'}
              </span>
              <span class="flex gap-4 text-[12px]">
                <button
                  type="button"
                  onClick={() => props.onMakeTodo(theme.todo)}
                  class="text-nt-muted hover:text-nt-accent"
                >
                  Make a todo
                </button>
                <button
                  type="button"
                  disabled={madeIdeas.includes(theme.title)}
                  onClick={() => void makeIdea(theme.title)}
                  class="text-nt-muted hover:text-nt-accent disabled:opacity-50"
                >
                  {madeIdeas.includes(theme.title) ? 'Idea saved' : 'Make an idea'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {braindumps.length === 0 ? (
        <EmptyLine>Nothing waiting.</EmptyLine>
      ) : (
        <Card class="p-2!">
          <ul aria-label="Braindumps" class="m-0 flex list-none flex-col gap-0.5 p-0">
            {braindumps.map((dump) => {
              const expanded = open === dump.path;
              const rest = preview(dump.text, dump.title);
              const asking = confirming === dump.path;
              return (
                <li key={dump.path} class="group">
                  <div class="flex items-center gap-1">
                    <div class="flex-1 min-w-0">
                      <Row
                        title={dump.title}
                        meta={expanded ? undefined : rest || undefined}
                        right={ageLabel(dump.createdAt, props.now)}
                        onClick={() => setOpen(expanded ? null : dump.path)}
                        expanded={expanded}
                      />
                    </div>
                    <span
                      class={`flex shrink-0 items-center focus-within:opacity-100 group-hover:opacity-100 ${
                        asking || busyPath === dump.path ? '' : 'opacity-0'
                      }`}
                    >
                      <IconButton
                        label="Open in the console"
                        size={28}
                        onClick={() => props.onOpenFile(dump.path)}
                      >
                        ↗
                      </IconButton>
                      <IconButton
                        label={asking ? `Really delete ${dump.title}` : `Delete ${dump.title}`}
                        size={28}
                        class={asking ? 'w-auto! px-2 text-nt-chip text-[var(--k-bad)]' : ''}
                        disabled={busyPath !== null}
                        onClick={() => {
                          if (!asking) {
                            setConfirming(dump.path);
                            return;
                          }
                          setConfirming(null);
                          props.onDelete(dump.path, dump.sha);
                        }}
                        onBlur={() =>
                          setConfirming((current) => (current === dump.path ? null : current))
                        }
                      >
                        {busyPath === dump.path ? '…' : asking ? 'delete?' : '✕'}
                      </IconButton>
                    </span>
                  </div>
                  {expanded && (
                    <p
                      data-braindump-text
                      class="m-0 whitespace-pre-wrap break-words px-4 pb-3 text-nt-body text-[var(--k-fg2)]"
                    >
                      {dump.text}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </section>
  );
}
