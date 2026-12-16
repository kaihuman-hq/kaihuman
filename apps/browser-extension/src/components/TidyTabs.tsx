import { newItemId } from '@kaihuman/formats';
import { useEffect, useState } from 'preact/hooks';
import type { TabProposal, TidyTab } from '../background/ai/tidy';
import { send } from '../palette/port';
import { Button, errorClass } from './atoms';

interface Loaded {
  tabs: TidyTab[];
  proposals: TabProposal[];
  streams: { id: string; name: string }[];
}

const plural = (count: number) => `${count} tab${count === 1 ? '' : 's'}`;

/**
 * The popup's "Tidy open tabs": one proposed group at a time. Every action is the user's own
 * click, and the tabs are closed only by "Close these tabs".
 */
export function TidyTabs({ onClose }: { onClose: () => void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [index, setIndex] = useState(0);
  const [choosingStream, setChoosingStream] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    send({ type: 'TIDY_TABS' }).then(
      (response) => setLoaded(response as Loaded),
      (e: Error) => setError(e.message),
    );
  }, []);

  const proposal = loaded?.proposals[index];
  const tabs = proposal
    ? proposal.tabIds.flatMap((id) => loaded?.tabs.find((tab) => tab.id === id) ?? [])
    : [];

  const next = () => {
    setChoosingStream(false);
    setIndex((current) => current + 1);
  };

  const act = async (work: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      setMessage(await work());
      next();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const saveGroup = () =>
    act(async () => {
      const { count, name } = await send({
        type: 'SAVE_PINNED_TAB_GROUP',
        name: proposal?.name,
        tabs: tabs.map(({ url, title }) => ({ url, title })),
      });
      return `Saved ${name} with ${plural(count)}`;
    });

  const pinToStream = (streamId: string, streamName: string) =>
    act(async () => {
      const at = new Date().toISOString();
      await send({
        type: 'WORK_OPS',
        ops: tabs.map((tab) => ({
          op: 'pin' as const,
          streamId,
          itemId: newItemId(),
          url: tab.url,
          title: tab.title,
          labels: [],
          at,
        })),
      });
      return `Pinned ${plural(tabs.length)} to ${streamName}`;
    });

  const closeTabs = () =>
    act(async () => {
      await send({ type: 'TIDY_CLOSE_TABS', tabIds: tabs.map((tab) => tab.id) });
      return `Closed ${plural(tabs.length)}`;
    });

  return (
    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="m-0 text-nt-headline text-[var(--k-fg)]">Tidy open tabs</h2>
        <Button kind="ghost" size="sm" onClick={onClose}>
          Back
        </Button>
      </div>

      {!loaded && !error && <p class="text-nt-meta text-[var(--k-mut)]">Looking at your tabs…</p>}

      {loaded && proposal && (
        <div class="space-y-2">
          <p class="text-nt-meta text-[var(--k-mut)]">
            Group {index + 1} of {loaded.proposals.length}
          </p>
          <div class="p-3 rounded-[14px] bg-[var(--k-paper2)] space-y-1">
            <div class="text-nt-row text-[var(--k-fg)] truncate">{proposal.name}</div>
            <ul class="space-y-0.5">
              {tabs.map((tab) => (
                <li key={tab.id} class="text-nt-body text-[var(--k-fg2)] truncate" title={tab.url}>
                  {tab.title}
                </li>
              ))}
            </ul>
          </div>

          {choosingStream ? (
            <div class="space-y-1">
              <p class="text-nt-meta text-[var(--k-mut)]">Pin all to which stream?</p>
              {loaded.streams.length === 0 && (
                <p class="text-nt-meta text-[var(--k-mut)]">There are no streams yet.</p>
              )}
              <div class="flex flex-wrap gap-1">
                {loaded.streams.map((stream) => (
                  <Button
                    key={stream.id}
                    size="sm"
                    disabled={busy}
                    onClick={() => pinToStream(stream.id, stream.name)}
                  >
                    {stream.name}
                  </Button>
                ))}
                <Button
                  size="sm"
                  kind="ghost"
                  disabled={busy}
                  onClick={() => setChoosingStream(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div class="flex flex-wrap gap-1">
              <Button size="sm" disabled={busy} onClick={saveGroup}>
                Save as pinned-tab group
              </Button>
              <Button size="sm" disabled={busy} onClick={() => setChoosingStream(true)}>
                Pin all to stream…
              </Button>
              <Button size="sm" disabled={busy} onClick={closeTabs}>
                Close these tabs
              </Button>
              <Button size="sm" kind="ghost" disabled={busy} onClick={next}>
                Skip
              </Button>
            </div>
          )}
        </div>
      )}

      {loaded && !proposal && (
        <p class="text-nt-meta text-[var(--k-mut)]">
          {loaded.proposals.length === 0
            ? 'Nothing to tidy: no tabs belong together yet.'
            : 'That was the last group.'}
        </p>
      )}

      {error ? (
        <div class={errorClass}>{error}</div>
      ) : (
        message && <div class="text-nt-meta text-[var(--k-ok)]">{message}</div>
      )}
    </section>
  );
}
