import type { PinnedStatus, WorkItemStatus } from '../background/work/types.js';
import { Chip } from '../components/atoms.js';

/** How urgent a row looks: drives its status dot and which chips are warnings. */
export type Tone = 'bad' | 'warn' | 'good' | 'new' | 'plain';

/** The dot colour of a tone; plain has no signal, so it stays a quiet grey. */
export const TONE_DOT: Record<Tone, string> = {
  bad: 'var(--k-bad)',
  warn: 'var(--k-warn)',
  good: 'var(--k-ok)',
  new: 'var(--k-lime)',
  plain: 'var(--k-line2)',
};

/** State reads as a neutral chip with a dot; only failing checks and overdue earn the warn chip. */
const WARN_LABELS: ReadonlySet<string> = new Set([
  'CI ✗',
  'CI failing',
  'checks failed',
  'overdue',
]);

export function ToneChip({ label, tone }: { label: string; tone: Tone }) {
  return (
    <Chip kind={tone === 'bad' && WARN_LABELS.has(label) ? 'warn' : 'neutral'}>
      {tone !== 'plain' && tone !== 'new' && <StatusDot tone={tone} />}
      {label}
    </Chip>
  );
}

export function StatusDot({ tone }: { tone: Tone }) {
  return (
    <span
      aria-hidden="true"
      data-tone={tone}
      class="mr-1.5 inline-block size-1.5 shrink-0 rounded-full align-middle"
      style={{
        background: TONE_DOT[tone],
        // Lime on a white card needs an edge to read; the token is transparent in dark.
        boxShadow: tone === 'new' ? '0 0 0 1px var(--k-mark-edge)' : undefined,
      }}
    />
  );
}

/** A label the user typed: always the outlined label chip, cut when long. */
export function LabelChip({ name }: { name: string }) {
  let hue = 0;
  for (const char of name) hue = (hue * 31 + char.charCodeAt(0)) % 360;
  return (
    <span class="min-w-0 max-w-[9rem]" title={name}>
      <Chip kind="label" hue={hue}>
        {name}
      </Chip>
    </span>
  );
}

const REVIEW = {
  approved: ['approved', 'good'],
  changes_requested: ['changes requested', 'bad'],
  review_required: ['review requested', 'warn'],
} as const satisfies Record<string, readonly [string, Tone]>;
const CI = {
  success: ['CI ✓', 'good'],
  failure: ['CI ✗', 'bad'],
  pending: ['CI ●', 'warn'],
} as const satisfies Record<string, readonly [string, Tone]>;

type ChipSpec = readonly [label: string, tone: Tone];

export const chipsOf = (
  status: WorkItemStatus | PinnedStatus | undefined,
  unread: boolean,
): ChipSpec[] => {
  const chips: ChipSpec[] = [];
  if (status && 'error' in status) {
    chips.push([status.error === 'forbidden' ? 'no access' : 'not found', 'bad']);
  } else if (status) {
    if (status.state !== 'open') chips.push([status.state, 'plain']);
    if (status.isDraft) chips.push(['draft', 'plain']);
    if (status.review) chips.push(REVIEW[status.review]);
    if (status.ci) chips.push(CI[status.ci]);
    if (status.conflict) chips.push(['conflict', 'bad']);
  }
  if (unread) chips.push(['• new', 'new']);
  return chips;
};

const RANK: Tone[] = ['bad', 'warn', 'good', 'new', 'plain'];

/** The most urgent tone among a row's signals; a merged or closed item has nothing left to do. */
export function toneOf(
  status: WorkItemStatus | PinnedStatus | undefined,
  unread: boolean,
  extra: Tone[] = [],
): Tone {
  if (status && !('error' in status) && status.state !== 'open') return 'plain';
  const tones = [...chipsOf(status, unread).map(([, tone]) => tone), ...extra];
  return RANK.find((tone) => tones.includes(tone)) ?? 'plain';
}

/** Review, CI and merge-state chips for a PR or issue; shared by the inbox and the streams. */
export function StatusChips({
  status,
  unread,
}: {
  status: WorkItemStatus | PinnedStatus | undefined;
  unread: boolean;
}) {
  return (
    <>
      {chipsOf(status, unread).map(([label, tone]) => (
        <ToneChip key={label} label={label} tone={tone} />
      ))}
    </>
  );
}
