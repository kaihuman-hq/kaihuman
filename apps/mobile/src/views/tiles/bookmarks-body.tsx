import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  addBookmarkEntry,
  type Bookmark,
  type BookmarkSort,
  type BookmarksView,
  bookmarksView,
  deleteBookmarkEntry,
  editBookmarkEntry,
  parseTagInput,
  recordBookmarkUse,
  setBookmarkPinned,
} from '../../components/widgets/tile-controllers.js';
import { useTheme } from '../../theme/theme.js';
import { Button, Chip, haptics, Icon, TextField } from '../../ui/index.js';
import type { AddFormProps, Ctx } from './bodies.js';
import { EmptyLine, FormButtons, ItemRow, Rows } from './parts.js';

const COLLAPSED = 5;
const SORTS: readonly { value: BookmarkSort; label: string }[] = [
  { value: 'NEWEST', label: 'Newest' },
  { value: 'MOST_USED', label: 'Most used' },
  { value: 'LEAST_USED', label: 'Least used' },
  { value: 'FRECENCY', label: 'Frecency' },
];

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/** One line of chips that scrolls sideways, so the filters never push the list off the screen. */
function ChipLine({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>
    </ScrollView>
  );
}

/** Shared by add and edit: address, optional title, optional comma-separated tags. */
function BookmarkForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Bookmark;
  submitLabel: string;
  onSubmit: (draft: { url: string; title: string; tags: string[] }) => boolean;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState(initial?.url ?? '');
  const [title, setTitle] = useState(initial?.title === initial?.url ? '' : (initial?.title ?? ''));
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '');
  return (
    <View style={{ gap: 12 }}>
      <TextField
        label="Bookmark URL"
        value={url}
        onChangeText={setUrl}
        placeholder="https://"
        keyboardType="url"
        autoCapitalize="none"
      />
      <TextField
        label="Title (optional)"
        value={title}
        onChangeText={setTitle}
        placeholder="Defaults to the address"
      />
      <TextField
        label="Tags (optional)"
        value={tags}
        onChangeText={setTags}
        placeholder="work, reading"
        autoCapitalize="none"
        helper="Separate tags with commas"
      />
      <FormButtons
        saveLabel={submitLabel}
        onSave={() => {
          if (onSubmit({ url, title, tags: parseTagInput(tags) })) haptics.success();
          else haptics.error();
        }}
        onCancel={onCancel}
        disabled={!url.trim()}
      />
    </View>
  );
}

export function BookmarkAddForm({ ctx, onDone }: AddFormProps) {
  return (
    <BookmarkForm
      submitLabel="Save bookmark"
      onCancel={onDone}
      onSubmit={(d) => {
        const ok = ctx.apply(addBookmarkEntry(ctx.content, d, ctx.now));
        if (ok) onDone();
        return ok;
      }}
    />
  );
}

export function Bookmarks({ initial, ctx }: { initial: BookmarksView; ctx: Ctx }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | undefined>();
  const [sort, setSort] = useState<BookmarkSort>('NEWEST');
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const { colors } = useTheme();
  const filtered = Boolean(query.trim() || tag || sort !== 'NEWEST');
  // The tile's own view is the unfiltered default; any filter re-derives it from the file text.
  const view = filtered ? bookmarksView(ctx.content, { text: query, tag, sort }, ctx.now) : initial;
  // A tag that vanished (last bookmark with it was deleted) must not leave an empty, stuck filter.
  const activeTag = tag && view.tags.includes(tag) ? tag : undefined;
  const allTags = filtered ? bookmarksView(ctx.content, {}, ctx.now).tags : initial.tags;
  // Pinned bookmarks lead, keeping the chosen order within each group.
  const ordered = [
    ...view.bookmarks.filter((b) => b.pinned),
    ...view.bookmarks.filter((b) => !b.pinned),
  ];
  const shown = all ? ordered : ordered.slice(0, COLLAPSED);

  const open = (b: Bookmark) => {
    void openBrowserAsync(b.url).catch(() => {});
    ctx.apply(recordBookmarkUse(ctx.content, b.id, ctx.now));
  };

  const row = (b: Bookmark) =>
    editing === b.id ? (
      <BookmarkForm
        key={b.id}
        initial={b}
        submitLabel="Save changes"
        onCancel={() => setEditing(null)}
        onSubmit={(d) => {
          const ok = ctx.apply(editBookmarkEntry(ctx.content, b.id, d, ctx.now));
          if (ok) setEditing(null);
          return ok;
        }}
      />
    ) : (
      <ItemRow
        key={b.id}
        testID={`bookmark-${b.id}`}
        title={b.title}
        subtitle={[hostOf(b.url), ...b.tags.map((t) => `#${t}`)].join(' · ')}
        leading={
          <Icon
            name={b.pinned ? 'star' : 'bookmark'}
            size={20}
            color={b.pinned ? colors.accent : colors.tertiaryLabel}
          />
        }
        trailing={
          <Icon name="chevronRight" size={14} color={colors.tertiaryLabel} weight="semibold" />
        }
        onPress={() => open(b)}
        actions={[
          { label: 'Open', onPress: () => open(b) },
          {
            label: b.pinned ? 'Unpin' : 'Pin',
            onPress: () => {
              if (ctx.apply(setBookmarkPinned(ctx.content, b.id, !b.pinned, ctx.now)))
                haptics.success();
            },
          },
          { label: 'Edit', onPress: () => setEditing(b.id) },
          {
            label: 'Delete bookmark',
            destructive: true,
            onPress: () => {
              if (ctx.apply(deleteBookmarkEntry(ctx.content, b.id, ctx.now))) haptics.warning();
            },
          },
        ]}
      />
    );

  return (
    <>
      <TextField
        label="Search bookmarks"
        value={query}
        onChangeText={setQuery}
        placeholder="Search bookmarks"
        variant="search"
      />
      {allTags.length > 0 ? (
        <ChipLine>
          <Chip label="All" selected={!activeTag} onPress={() => setTag(undefined)} />
          {allTags.map((t) => (
            <Chip
              key={t}
              label={`#${t}`}
              accessibilityLabel={`Tag ${t}`}
              selected={activeTag === t}
              onPress={() => setTag(activeTag === t ? undefined : t)}
            />
          ))}
        </ChipLine>
      ) : null}
      <ChipLine>
        {SORTS.map((s) => (
          <Chip
            key={s.value}
            label={s.label}
            accessibilityLabel={`Sort ${s.label}`}
            selected={sort === s.value}
            onPress={() => setSort(s.value)}
          />
        ))}
      </ChipLine>
      {ordered.length === 0 ? (
        <EmptyLine>{filtered ? 'No bookmarks match.' : 'No bookmarks yet.'}</EmptyLine>
      ) : (
        <>
          <Rows>{shown.map(row)}</Rows>
          {ordered.length > COLLAPSED ? (
            <Button
              variant="plain"
              size="small"
              label={all ? 'Show fewer' : `Show all ${ordered.length} bookmarks`}
              onPress={() => setAll(!all)}
            />
          ) : null}
        </>
      )}
    </>
  );
}
