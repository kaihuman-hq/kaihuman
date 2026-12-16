import { buildInbox, workSummary } from '../background/work/inbox';
import { Card, SectionHead } from '../components/atoms';
import { useOpenSidePanel } from '../sidepanel/open-panel';
import { useInboxLabels } from '../sidepanel/useInboxLabels';
import { useWorkState } from '../sidepanel/useWorkState';

const REASON_LABELS: Record<string, string> = {
  'review-requested': 'review requested',
  assigned: 'assigned',
  failing: 'CI failing',
  'changes-requested': 'changes requested',
  'ready-to-merge': 'ready to merge',
};

const SHOWN_ROWS = 3;

/** What waits on the user in GitHub; a click opens the side panel where it is worked through. */
export function WorkCard() {
  const { snapshot, streams, file, dismissed } = useWorkState();
  // Muted rows leave the card as they leave the badge. Read from the cache, never asked of the model.
  const { muted } = useInboxLabels();
  // Opened from the click itself: the worker cannot open the panel on the page's behalf.
  const openSidePanel = useOpenSidePanel();
  // Signed in as the side panel decides it: the worker polls with a work token alone.
  const signedIn = snapshot ? snapshot.problem?.kind !== 'signed-out' : streams !== undefined;
  if (!signedIn) return null;

  const summary = snapshot
    ? workSummary(snapshot, file, dismissed, muted)
    : { waiting: 0, activity: 0, redCiInStreams: 0 };
  const parts = [
    summary.waiting > 0 && `${summary.waiting} waiting on you`,
    summary.activity > 0 && `${summary.activity} new`,
    summary.redCiInStreams > 0 && `${summary.redCiInStreams} red CI in streams`,
  ].filter(Boolean);

  // The card stays when nothing is waiting: it is the start page's way into the panel.
  const headline =
    parts.length > 0
      ? parts.join(' · ')
      : snapshot?.problem?.kind === 'auth'
        ? 'GitHub refused the token — open the side panel.'
        : 'Nothing waiting — open work panel';
  const rows = snapshot
    ? buildInbox(snapshot, file, dismissed, new Date(), muted).waiting.slice(0, SHOWN_ROWS)
    : [];
  return (
    <Card as="section" class="flex flex-col gap-3 [&>[data-kind=section-head]]:mb-0">
      <SectionHead title="Work" />
      <button
        type="button"
        aria-label="Open work in the side panel"
        onClick={openSidePanel}
        class="-mx-2 flex cursor-pointer flex-col gap-1 rounded-[14px] border-0 bg-transparent px-2 py-2 text-left text-inherit hover:bg-[var(--k-paper2)] focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]"
      >
        <span class="text-nt-row text-[var(--k-fg)]">{headline}</span>
        {rows.map((row) => (
          <span key={row.key} class="flex items-baseline justify-between gap-3 text-nt-body">
            <span class="truncate text-[var(--k-fg2)]">{row.title}</span>
            <span class="shrink-0 text-nt-meta text-[var(--k-mut)]">
              {REASON_LABELS[row.reasons[0] ?? ''] ?? row.reasons[0]}
            </span>
          </span>
        ))}
      </button>
    </Card>
  );
}
