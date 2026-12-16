import { Chip } from '@kaihuman/ui';

const kind = (state: string) =>
  state === 'overdue' ? 'warn' : state === 'paid' || state === 'accepted' ? 'selected' : 'neutral';

/** State of an invoice or offer. */
export function StatusPill({ state }: { state: string }) {
  return <Chip kind={kind(state)}>{state}</Chip>;
}
