import { newItemId, newStreamId, type StreamOp, type StreamsFile } from '@kaihuman/formats';
import { useEffect, useState } from 'preact/hooks';
import { AI_CACHE_KEY } from '../background/ai/cache.js';
import type { InboxRow } from '../background/work/inbox.js';
import type { WorkItemStatus } from '../background/work/types.js';
import { send } from '../palette/port.js';
import { age } from './age.js';
import {
  Choice,
  errorText,
  Heading,
  iconButton,
  listClass,
  NewStreamInput,
  rowShell,
} from './controls.js';
import {
  chipsOf,
  LabelChip,
  StatusChips,
  StatusDot,
  type Tone,
  ToneChip,
  toneOf,
} from './StatusChips.js';
import { fileAsSuggested, suggestionName, useSuggestion } from './useSuggestion.js';

const REASONS: Record<string, readonly [label: string, tone: Tone]> = {
  'review-requested': ['review requested', 'warn'],
  assigned: ['assigned', 'plain'],
  failing: ['CI failing', 'bad'],
  'changes-requested': ['changes requested', 'bad'],
  'ready-to-merge': ['ready to merge', 'good'],
};
const reasonOf = (reason: string) =>
  REASONS[reason] ?? ([reason.replaceAll('_', ' '), 'plain'] as const);

/**
 * One chip per meaning. A row can carry the same reason from a search and from a notification
 * thread (`review-requested` and `review_requested`), and the status chips often say the same
 * thing again (`review requested`, `CI ✗` for `CI failing`), so repeats and echoes are dropped.
 */
export function reasonChips(
  reasons: readonly string[],
  status: WorkItemStatus | undefined,
  unread: boolean,
): (readonly [label: string, tone: Tone])[] {
  const seen = new Set(chipsOf(status, unread).map(([label]) => label));
  if (status?.ci === 'failure') seen.add('CI failing');
  const chips: (readonly [string, Tone])[] = [];
  for (const [label, tone] of reasons.map(reasonOf)) {
    if (seen.has(label)) continue;
    seen.add(label);
    chips.push([label, tone]);
  }
  return chips;
}

interface Props {
  file: StreamsFile | null;
  readOnly: boolean;
  /** row key → the user's label for it. */
  labels?: Record<string, string>;
  /** One-line summaries by item key; absent while the model has not written them. */
  tldrs?: Record<string, string>;
}

/**
 * The TL;DRs the worker has written, asked for once per snapshot (`stamp` changes with it) and
 * again when the AI cache changes: the summaries are written after the snapshot, by the precompute
 * run, and should show without waiting for the next snapshot.
 */
export function useTldrs(stamp: number | undefined): Record<string, string> {
  const [tldrs, setTldrs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (stamp === undefined) return;
    let live = true;
    const ask = () =>
      send({ type: 'GET_TLDRS' }).then(
        (response) => {
          if (!live || typeof response !== 'object' || response === null) return;
          const next: Record<string, string> = {};
          for (const [key, value] of Object.entries(response)) {
            if (typeof value === 'string' && value !== '') next[key] = value;
          }
          setTldrs(next);
        },
        () => {},
      );
    // A precompute run writes many cache entries in a row; one question covers the burst.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area !== 'local' || !(AI_CACHE_KEY in changes)) return;
      clearTimeout(timer);
      timer = setTimeout(() => void ask(), 100);
    };
    void ask();
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      live = false;
      clearTimeout(timer);
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [stamp]);
  return tldrs;
}

function PinMenu({ row, file, onDone }: { row: InboxRow; file: StreamsFile; onDone: () => void }) {
  const [error, setError] = useState<string>();
  const [naming, setNaming] = useState(file.streams.length === 0);
  const pin = async (streamId: ReturnType<typeof newStreamId>, extra: StreamOp[] = []) => {
    const at = new Date().toISOString();
    const op: StreamOp = {
      op: 'pin',
      streamId,
      itemId: newItemId(),
      url: row.url,
      title: row.title,
      labels: [],
      at,
    };
    try {
      await send({ type: 'WORK_OPS', ops: [...extra, op] });
      onDone();
    } catch (failure) {
      setError(errorText(failure));
    }
  };
  const create = (name: string) => {
    const streamId = newStreamId();
    void pin(streamId, [{ op: 'addStream', streamId, name, at: new Date().toISOString() }]);
  };
  return (
    <div class="flex flex-col gap-1.5 pt-2">
      <span class="text-nt-meta text-nt-muted">Pin to a stream</span>
      {naming ? (
        <NewStreamInput
          submit="Add and pin"
          onCreate={create}
          onCancel={() => (file.streams.length === 0 ? onDone() : setNaming(false))}
        />
      ) : (
        <div class="flex flex-wrap gap-1">
          {file.streams.map((stream) => (
            <Choice key={stream.id} title={stream.name} onClick={() => void pin(stream.id)}>
              {stream.name}
            </Choice>
          ))}
          <Choice onClick={() => setNaming(true)}>+ New stream</Choice>
        </div>
      )}
      {error && (
        <p class="m-0 text-nt-meta text-[var(--k-bad)] [overflow-wrap:anywhere]">{error}</p>
      )}
    </div>
  );
}

function Row({
  row,
  unread,
  dismissible,
  failed,
  onDismiss,
  file,
  readOnly,
  labels,
  tldrs,
}: {
  row: InboxRow;
  unread: boolean;
  dismissible: boolean;
  failed: boolean;
  onDismiss: () => void;
} & Props) {
  const [menu, setMenu] = useState(false);
  const [pinError, setPinError] = useState<string>();
  const suggestion = useSuggestion(
    file,
    file && !readOnly ? { url: row.url, title: row.title } : undefined,
  );
  const suggested = suggestion && file ? suggestionName(file, suggestion) : undefined;
  const open = () => {
    const message: Record<string, string> = { type: 'WORK_OPEN', url: row.url };
    if (row.threadId) message.threadId = row.threadId;
    void send(message).catch(() => {});
  };
  const ref = row.number === undefined ? row.repo : `${row.repo}#${row.number}`;
  const reasons = row.reasons.map(reasonOf);
  const chips = reasonChips(row.reasons, row.status, unread);
  const tone = toneOf(
    row.status,
    unread,
    reasons.map(([, t]) => t),
  );
  return (
    <li data-kind="row" class={`group flex gap-2.5 ${rowShell}`}>
      <span class="pt-[7px]">
        <StatusDot tone={tone} />
      </span>
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <div class="flex items-start gap-1">
          <button
            type="button"
            title={row.title}
            data-clamp="2"
            class="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-nt-row text-nt-fg line-clamp-2 [overflow-wrap:anywhere] hover:text-nt-accent focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]"
            onClick={open}
          >
            {row.title}
          </button>
          <span class="shrink-0 pt-px text-nt-time tabular-nums text-nt-muted">
            {age(Date.parse(row.updatedAt))}
          </span>
        </div>
        {tldrs?.[row.key] && (
          <p class="m-0 text-nt-body text-[var(--k-fg2)] line-clamp-2 [overflow-wrap:anywhere]">
            {tldrs[row.key]}
          </p>
        )}
        <div class="flex items-center gap-1">
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            <span class="min-w-0 max-w-full truncate text-nt-meta text-nt-muted" title={ref}>
              {ref}
            </span>
            {chips.map(([label, t]) => (
              <ToneChip key={label} label={label} tone={t} />
            ))}
            {labels?.[row.key] && (
              <span data-label class="inline-flex min-w-0">
                <LabelChip name={labels[row.key] as string} />
              </span>
            )}
            <StatusChips status={row.status} unread={unread} />
          </div>
          <button
            type="button"
            class={iconButton}
            aria-label={`Pin ${row.title}`}
            aria-expanded={menu}
            title="Pin to a stream"
            disabled={readOnly || !file}
            onClick={() => setMenu(!menu)}
          >
            +
          </button>
          {dismissible && (
            <button
              type="button"
              class={iconButton}
              aria-label={`Dismiss ${row.title}`}
              title="Dismiss until it changes"
              onClick={onDismiss}
            >
              ✕
            </button>
          )}
        </div>
        {suggestion && suggested && !menu && (
          <button
            type="button"
            aria-label={`Pin ${row.title} to ${suggested}`}
            title={
              suggestion.reason ??
              (suggestion.source === 'model'
                ? "Suggested by Chrome's on-device model"
                : 'Most items from this repository are in this stream')
            }
            class="flex min-w-0 max-w-full items-baseline gap-1.5 self-start text-left text-nt-meta text-nt-muted hover:text-nt-accent focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]"
            onClick={() => {
              setPinError(undefined);
              fileAsSuggested(suggestion, row).catch((failure) => setPinError(errorText(failure)));
            }}
          >
            <span aria-hidden="true" class="shrink-0">
              →
            </span>
            <span class="truncate">
              {suggestion.stream.kind === 'new' ? `New stream “${suggested}”` : suggested}
            </span>
            {suggestion.labels.length > 0 && (
              <span class="shrink-0 text-nt-faint">{suggestion.labels.join(', ')}</span>
            )}
            {suggestion.reason && <span class="truncate text-nt-faint">{suggestion.reason}</span>}
          </button>
        )}
        {pinError && (
          <p class="m-0 text-nt-meta text-[var(--k-bad)] [overflow-wrap:anywhere]">{pinError}</p>
        )}
        {menu && file && !readOnly && (
          <PinMenu row={row} file={file} onDone={() => setMenu(false)} />
        )}
        {failed && (
          <p class="m-0 text-nt-meta text-[var(--k-bad)]">Could not dismiss. Try again.</p>
        )}
      </div>
    </li>
  );
}

function Section({
  title,
  rows,
  dismissible,
  unread,
  file,
  readOnly,
  labels,
  tldrs,
}: { title: string; rows: InboxRow[]; dismissible: boolean; unread?: Set<string> } & Props) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Set<string>>(new Set());
  // Keyed by timestamp too: a newer update to a dismissed item must show again.
  const slot = (row: InboxRow) => `${row.key}@${row.updatedAt}`;
  const shown = rows.filter((row) => !hidden.has(slot(row)));
  const update = (set: Set<string>, key: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(key);
    else next.delete(key);
    return next;
  };
  const dismiss = (row: InboxRow) => {
    setHidden((h) => update(h, slot(row), true));
    setFailed((f) => update(f, slot(row), false));
    const message: Record<string, string> = {
      type: 'WORK_DISMISS',
      key: row.key,
      updatedAt: row.updatedAt,
    };
    if (row.threadId) message.threadId = row.threadId;
    send(message).catch(() => {
      setHidden((h) => update(h, slot(row), false));
      setFailed((f) => update(f, slot(row), true));
    });
  };
  return (
    <section class="flex flex-col" data-section={title}>
      <Heading title={title} count={shown.length} />
      {shown.length > 0 && (
        <ul class={listClass}>
          {shown.map((row) => (
            <Row
              key={row.key}
              row={row}
              file={file}
              readOnly={readOnly}
              labels={labels}
              tldrs={tldrs}
              dismissible={dismissible}
              failed={failed.has(slot(row))}
              unread={unread?.has(row.key) ?? row.threadId !== undefined}
              onDismiss={() => dismiss(row)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

export function InboxSection(props: { title: string; rows: InboxRow[] } & Props) {
  return <Section {...props} dismissible />;
}

const asRow = (status: WorkItemStatus): InboxRow => ({
  key: status.key,
  url: status.url,
  title: status.title,
  repo: status.repo,
  number: status.number,
  kind: status.kind,
  reasons: [],
  updatedAt: status.updatedAt,
  status,
});

export function MineSection({
  prs,
  unread,
  ...rest
}: { title: string; prs: WorkItemStatus[]; unread: Set<string> } & Props) {
  return <Section {...rest} rows={prs.map(asRow)} dismissible={false} unread={unread} />;
}
