import { useEffect, useState } from 'preact/hooks';
import { PINNED_TABS_PATH } from '../background/pinned-tabs';
import { Button, Card, errorClass, fieldClass, SectionHead } from './atoms';

interface GroupSummary {
  id: string;
  name: string;
  createdAt: string;
  tabCount: number;
  favorite: boolean;
}

interface PinnedTabsPanelProps {
  repo: string;
}

const formatCreatedAt = (createdAt: string) => {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime())
    ? 'unknown date'
    : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const plural = (count: number) => `${count} tab${count === 1 ? '' : 's'}`;

export function PinnedTabsPanel({ repo }: PinnedTabsPanelProps) {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editing, setEditing] = useState<{ id: string; mode: 'rename' | 'delete' } | null>(null);
  const [draftName, setDraftName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = (message: Record<string, unknown>): Promise<any> =>
    new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(message, (response) => {
        const failure = chrome.runtime.lastError?.message || response?.error;
        if (failure) reject(new Error(failure));
        else resolve(response);
      });
    });

  const refresh = async () => {
    const response = await send({ type: 'LIST_PINNED_TAB_GROUPS' });
    setGroups(response.groups);
    setActiveId(response.activeId);
  };

  // The popup is short-lived, so the group list is fetched once when it opens. The port is
  // held for as long as the popup lives: MV3 collects an idle service worker after ~30s, and
  // without this a request sent after a pause (typing a new group name) races its teardown and
  // fails with "The message port closed before a response was received".
  useEffect(() => {
    const port = chrome.runtime.connect({ name: 'pinned-tabs-popup' });
    refresh().catch((e: Error) => setError(e.message));
    return () => port.disconnect();
  }, []);

  const run = async (label: string, action: () => Promise<string>) => {
    setBusy(label);
    setError(null);
    setMessage(null);
    try {
      setMessage(await action());
      await refresh();
    } catch (e: any) {
      setError(e.message || 'Unknown error');
    } finally {
      setBusy(null);
    }
  };

  const load = (group: GroupSummary) =>
    run(`load:${group.id}`, async () => {
      const { opened, unpinned } = await send({
        type: 'LOAD_PINNED_TAB_GROUP',
        groupId: group.id,
      });
      if (opened === 0 && unpinned === 0) return `${group.name} is already loaded`;
      const parts = [opened && `pinned ${plural(opened)}`, unpinned && `unpinned ${unpinned}`];
      return `${group.name}: ${parts.filter(Boolean).join(', ')}`;
    });

  const update = (group: GroupSummary) =>
    run(`save:${group.id}`, async () => {
      const { count } = await send({ type: 'SAVE_PINNED_TAB_GROUP', groupId: group.id });
      return `Updated ${group.name} with ${plural(count)}`;
    });

  const rename = (group: GroupSummary) =>
    run(`rename:${group.id}`, async () => {
      const { name } = await send({
        type: 'RENAME_PINNED_TAB_GROUP',
        groupId: group.id,
        name: draftName,
      });
      setEditing(null);
      return `Renamed to ${name}`;
    });

  const remove = (group: GroupSummary) =>
    run(`delete:${group.id}`, async () => {
      const { name } = await send({ type: 'DELETE_PINNED_TAB_GROUP', groupId: group.id });
      setEditing(null);
      return `Deleted ${name}`;
    });

  const move = (group: GroupSummary, offset: -1 | 1) =>
    run(`move:${group.id}`, async () => {
      await send({ type: 'MOVE_PINNED_TAB_GROUP', groupId: group.id, offset });
      return `Moved ${group.name} ${offset < 0 ? 'up' : 'down'}`;
    });

  const toggleFavorite = (group: GroupSummary) =>
    run(`favorite:${group.id}`, async () => {
      await send({
        type: 'FAVORITE_PINNED_TAB_GROUP',
        groupId: group.id,
        favorite: !group.favorite,
      });
      return group.favorite
        ? `Removed ${group.name} from favourites`
        : `Added ${group.name} to favourites`;
    });

  const toggleEditMode = () => {
    setEditing(null);
    setEditMode((on) => !on);
  };

  const startRename = (group: GroupSummary) => {
    setDraftName(group.name);
    setEditing({ id: group.id, mode: 'rename' });
  };

  const saveAsNew = () =>
    run('save:new', async () => {
      const { count, name } = await send({ type: 'SAVE_PINNED_TAB_GROUP', name: newName });
      setNewName('');
      return `Saved ${name} with ${plural(count)}`;
    });

  return (
    <Card as="section">
      {/* The file path stays in the tooltip: it is where the groups live, not something to read. */}
      <SectionHead
        title="Pinned tabs"
        meta={
          <Button
            kind={editMode ? 'secondary' : 'ghost'}
            aria-pressed={editMode}
            size="sm"
            onClick={toggleEditMode}
            disabled={!!busy}
            title={
              editMode
                ? 'Leave edit mode'
                : `Rename, reorder or delete groups (${repo}/${PINNED_TABS_PATH})`
            }
          >
            {editMode ? 'Done' : 'Edit'}
          </Button>
        }
      />

      <div class="flex flex-col gap-0.5">
        {groups.length === 0 && !error && (
          <p class="m-0 px-1 text-nt-meta text-[var(--k-mut)]">
            No tab groups yet — pin some tabs and save them below.
          </p>
        )}
        {groups.map((group, index) => {
          const active = group.id === activeId;
          const edit = editing?.id === group.id ? editing.mode : null;
          return (
            <div
              key={group.id}
              class={`rounded-[14px] px-3 py-2 ${
                group.favorite ? 'bg-[var(--k-paper2)]' : 'hover:bg-[var(--k-paper2)]'
              }`}
            >
              {edit === 'rename' ? (
                <div class="flex items-center gap-1">
                  <input
                    type="text"
                    value={draftName}
                    onInput={(e) => setDraftName((e.target as HTMLInputElement).value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && draftName.trim()) rename(group);
                      if (e.key === 'Escape') setEditing(null);
                    }}
                    disabled={!!busy}
                    autofocus
                    class={fieldClass}
                  />
                  <Button
                    size="sm"
                    onClick={() => rename(group)}
                    disabled={!!busy || !draftName.trim()}
                  >
                    {busy === `rename:${group.id}` ? '...' : 'Save'}
                  </Button>
                  <Button kind="ghost" size="sm" onClick={() => setEditing(null)} disabled={!!busy}>
                    Cancel
                  </Button>
                </div>
              ) : edit === 'delete' ? (
                <div class="flex items-center justify-between gap-2">
                  <span class="min-w-0 truncate text-nt-body text-[var(--k-bad)]">
                    Delete {group.name}?
                  </span>
                  <div class="flex shrink-0 gap-1">
                    <Button kind="danger" size="sm" onClick={() => remove(group)} disabled={!!busy}>
                      {busy === `delete:${group.id}` ? 'Deleting...' : 'Delete'}
                    </Button>
                    <Button
                      kind="ghost"
                      size="sm"
                      onClick={() => setEditing(null)}
                      disabled={!!busy}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div class="flex min-h-[40px] items-center gap-2">
                  {/* Kept in the file's order here, where ↑/↓ arrange it; the start page puts
                      favourites first. */}
                  <button
                    type="button"
                    onClick={() => toggleFavorite(group)}
                    disabled={!!busy}
                    aria-pressed={group.favorite}
                    aria-label={
                      group.favorite
                        ? `Remove ${group.name} from favourites`
                        : `Add ${group.name} to favourites`
                    }
                    title={group.favorite ? 'Unfavourite' : 'Favourite'}
                    class={`shrink-0 cursor-pointer border-0 bg-transparent p-0 text-nt-row transition-colors disabled:opacity-40 ${
                      group.favorite
                        ? 'text-[var(--k-fg)]'
                        : 'text-[var(--k-mut)] hover:text-[var(--k-fg)]'
                    }`}
                  >
                    {group.favorite ? '★' : '☆'}
                  </button>
                  <div class="flex min-w-0 flex-1 flex-col justify-center">
                    <div
                      data-group-name
                      data-active={group.favorite}
                      title={group.name}
                      class={`truncate text-nt-row ${
                        group.favorite ? 'font-semibold text-[var(--k-fg)]' : 'text-[var(--k-fg)]'
                      }`}
                    >
                      {active && <span class="text-[var(--k-ok)]">● </span>}
                      {group.name}
                    </div>
                    {editMode && (
                      <span class="truncate text-nt-meta text-[var(--k-mut)]">
                        {plural(group.tabCount)} · {formatCreatedAt(group.createdAt)}
                      </span>
                    )}
                  </div>
                  {editMode ? (
                    <div class="flex shrink-0 items-center gap-0.5">
                      <Button
                        kind="ghost"
                        size="sm"
                        onClick={() => move(group, -1)}
                        disabled={!!busy || index === 0}
                        title="Move group up"
                        class="!px-2"
                      >
                        ↑
                      </Button>
                      <Button
                        kind="ghost"
                        size="sm"
                        onClick={() => move(group, 1)}
                        disabled={!!busy || index === groups.length - 1}
                        title="Move group down"
                        class="!px-2"
                      >
                        ↓
                      </Button>
                      <Button
                        kind="ghost"
                        size="sm"
                        onClick={() => startRename(group)}
                        disabled={!!busy}
                        title="Rename group"
                        class="!px-2"
                      >
                        Rename
                      </Button>
                      <Button
                        kind="ghost"
                        size="sm"
                        onClick={() => setEditing({ id: group.id, mode: 'delete' })}
                        disabled={!!busy}
                        title="Delete group"
                        class="!px-2"
                      >
                        Delete
                      </Button>
                    </div>
                  ) : active ? (
                    <Button
                      size="sm"
                      onClick={() => update(group)}
                      disabled={!!busy}
                      title={`Save this window's pinned tabs into ${group.name}`}
                      class="w-24"
                    >
                      {busy === `save:${group.id}` ? 'Saving...' : 'Update'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => load(group)}
                      disabled={!!busy}
                      title={`Pin the tabs of ${group.name} in this window`}
                      class="w-24"
                    >
                      {busy === `load:${group.id}` ? 'Loading...' : 'Load'}
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div class="mt-3 flex items-center gap-1">
        <input
          type="text"
          value={newName}
          onInput={(e) => setNewName((e.target as HTMLInputElement).value)}
          placeholder="New group name..."
          disabled={!!busy}
          class={fieldClass}
        />
        <Button size="sm" onClick={saveAsNew} disabled={!!busy || !newName.trim()}>
          {busy === 'save:new' ? 'Saving...' : 'Save current'}
        </Button>
      </div>

      {error ? (
        <div class={`mt-2 ${errorClass}`}>{error}</div>
      ) : (
        message && <div class="mt-2 text-nt-meta text-[var(--k-ok)]">{message}</div>
      )}
    </Card>
  );
}
