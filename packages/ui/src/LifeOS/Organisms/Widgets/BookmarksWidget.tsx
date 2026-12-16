import { toSafeUrl } from '@kaihuman/formats';
import { ExternalLink, Pencil, Pin, Star, Trash2 } from 'lucide-preact';
import { useMemo, useState } from 'preact/hooks';
import { cn } from '../../../utils';
import { Button } from '../../Atoms/Button';
import { Chip, hueOf } from '../../Atoms/Chip';
import { Segmented } from '../../Atoms/Segmented';
import { MonoHeader, MonoText } from '../../Atoms/Typography';
import {
  type Bookmark,
  type BookmarkEdit,
  type BookmarkSort,
  collectTags,
  deleteBookmark,
  filterBookmarks,
  parseBookmarks,
  serializeBookmarks,
  setBookmarkPinned,
  sortBookmarks,
  updateBookmark,
} from './BookmarksLogic';
import { CompactList, CompactWidgetLayout } from './CompactWidgetLayout';
import { SafeLink } from './SafeLink';

export interface BookmarksWidgetProps {
  content: string;
  mode?: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED' | 'MOBILE_COLLAPSED';
  className?: string;
  onChange?: (newContent: string) => void;
}

const SMALL_LIMIT = 8;

export const BookmarksWidget = ({
  content,
  mode = 'SMALL',
  className,
  onChange,
}: BookmarksWidgetProps) => {
  const config = useMemo(() => parseBookmarks(content), [content]);
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sort, setSort] = useState<BookmarkSort>('NEWEST');
  const [editingId, setEditingId] = useState<string | null>(null);

  const tags = useMemo(() => collectTags(config.bookmarks), [config.bookmarks]);
  const visible = useMemo(
    () => sortBookmarks(filterBookmarks(config.bookmarks, query, activeTag ?? undefined), sort),
    [config.bookmarks, query, activeTag, sort],
  );

  const handleDelete = (id: string) => {
    onChange?.(serializeBookmarks(deleteBookmark(config, id)));
  };

  /** Returns the rejection message so the editor can show it and stay open. */
  const handleSaveEdit = (id: string, edit: BookmarkEdit): string | undefined => {
    try {
      onChange?.(serializeBookmarks(updateBookmark(config, id, edit)));
      setEditingId(null);
      return undefined;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };

  const handleTogglePin = (bookmark: Bookmark) => {
    onChange?.(serializeBookmarks(setBookmarkPinned(config, bookmark.id, !bookmark.pinned)));
  };

  if (config.bookmarks.length === 0) {
    return (
      <div
        className={cn(
          'flex flex-col h-full w-full justify-center items-center text-[var(--k-mut)]',
          className,
        )}
      >
        <Star size={24} strokeWidth={1.7} className="mb-2 opacity-50" />
        <MonoText>No bookmarks yet</MonoText>
      </div>
    );
  }

  if (mode === 'MOBILE_COLLAPSED') {
    return (
      <div className={cn('flex flex-col items-center justify-center h-full w-full p-4', className)}>
        <MonoHeader className="text-k-title tabular-nums text-[var(--k-fg)] mb-1">
          {config.bookmarks.length}
        </MonoHeader>
        <MonoText className="text-k-meta text-[var(--k-mut)]">Bookmarks</MonoText>
      </div>
    );
  }

  if (mode === 'SMALL') {
    return (
      <div className={cn('flex flex-col h-full w-full overflow-hidden', className)}>
        <div className="divide-y divide-[var(--k-edge)] overflow-y-auto">
          {config.bookmarks.slice(0, SMALL_LIMIT).map((bookmark) => (
            <BookmarkRow key={bookmark.id} bookmark={bookmark} />
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'MOBILE_EXPANDED') {
    return (
      <CompactWidgetLayout className={className}>
        <div className="flex justify-end items-center shrink-0 pb-2">
          <MonoText className="text-k-meta text-[var(--k-mut)]">
            {config.bookmarks.length} saved
          </MonoText>
        </div>
        <CompactList>
          <div className="divide-y divide-[var(--k-edge)]">
            {config.bookmarks.map((bookmark) => (
              <BookmarkRow key={bookmark.id} bookmark={bookmark} />
            ))}
          </div>
        </CompactList>
      </CompactWidgetLayout>
    );
  }

  return (
    <div className={cn('flex flex-col h-full w-full', className)}>
      <div className="p-2 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={query}
            onInput={(e) => setQuery(e.currentTarget.value)}
            placeholder="Search bookmarks..."
            className="flex-1 bg-[var(--k-pane)] border border-[var(--k-edge)] rounded-[14px] focus:border-[var(--k-acc)] px-3 py-2 text-k-body text-[var(--k-fg)] focus:outline-none placeholder:text-[var(--k-mut)]"
          />
          <MonoText className="text-[var(--k-mut)] text-k-meta whitespace-nowrap">
            {visible.length}/{config.bookmarks.length}
          </MonoText>
        </div>
        <Segmented<BookmarkSort>
          label="Sort bookmarks"
          value={sort}
          onChange={setSort}
          options={[
            { value: 'NEWEST', label: 'Newest' },
            { value: 'LEAST_USED', label: 'Least used' },
            { value: 'MOST_USED', label: 'Most used' },
          ]}
        />
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={cn(
                  'rounded-full transition-colors',
                  activeTag === tag && 'ring-1 ring-[var(--k-fg2)]',
                )}
              >
                <Chip kind={activeTag === tag ? 'selected' : 'label'} hue={hueOf(tag)}>
                  {tag}
                </Chip>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--k-edge)]">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-[var(--k-mut)]">
            <Star size={32} strokeWidth={1.7} className="mb-2 opacity-50" />
            <MonoText>No bookmarks match.</MonoText>
          </div>
        ) : (
          visible.map((bookmark) =>
            editingId === bookmark.id ? (
              <BookmarkEditor
                key={bookmark.id}
                bookmark={bookmark}
                onSave={(edit) => handleSaveEdit(bookmark.id, edit)}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <BookmarkRow
                key={bookmark.id}
                bookmark={bookmark}
                onEdit={() => setEditingId(bookmark.id)}
                onTogglePin={() => handleTogglePin(bookmark)}
                onDelete={() => handleDelete(bookmark.id)}
              />
            ),
          )
        )}
      </div>
    </div>
  );
};

const formatCreatedAt = (createdAt: string) => {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
};

const formatUsage = (bookmark: Bookmark) => {
  if (bookmark.useCount === 0) return 'never opened';
  const when = formatCreatedAt(bookmark.lastUsedAt);
  const times = `opened ${bookmark.useCount}\u00d7`;
  return when ? `${times}, last ${when}` : times;
};

const editorInputClass =
  'w-full bg-transparent border border-[var(--k-edge)] focus:border-[var(--k-acc)] px-3 py-2 text-k-body text-[var(--k-fg)] focus:outline-none rounded-[14px]';

const BookmarkEditor = ({
  bookmark,
  onSave,
  onCancel,
}: {
  bookmark: Bookmark;
  onSave: (edit: BookmarkEdit) => string | undefined;
  onCancel: () => void;
}) => {
  const [title, setTitle] = useState(bookmark.title);
  const [url, setUrl] = useState(bookmark.url);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    setError(onSave({ title, url }) ?? null);
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
      className="py-2 px-2 flex flex-col gap-1.5 bg-[var(--k-paper2)] rounded-[14px]"
    >
      <input
        type="text"
        aria-label="Bookmark title"
        value={title}
        onInput={(e) => setTitle(e.currentTarget.value)}
        placeholder="Defaults to the URL"
        className={editorInputClass}
      />
      <input
        type="text"
        aria-label="Bookmark URL"
        value={url}
        onInput={(e) => setUrl(e.currentTarget.value)}
        placeholder="https://example.com"
        className={editorInputClass}
      />
      {error && <div className="text-k-meta text-[var(--k-bad)]">{error}</div>}
      <div className="flex gap-2">
        <Button type="submit" kind="secondary" size="sm" disabled={!url.trim()}>
          Save
        </Button>
        <Button kind="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
};

const BookmarkRow = ({
  bookmark,
  onEdit,
  onTogglePin,
  onDelete,
}: {
  bookmark: Bookmark;
  onEdit?: () => void;
  onTogglePin?: () => void;
  onDelete?: () => void;
}) => {
  const created = formatCreatedAt(bookmark.createdAt);
  const href = toSafeUrl(bookmark.url);

  return (
    <div className="py-2 px-2 group hover:bg-[var(--k-paper2)] rounded-[14px] transition-colors flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <SafeLink href={href} className="block">
          <MonoText className="text-k-row text-[var(--k-fg)] whitespace-normal break-words block">
            {bookmark.title}
          </MonoText>
        </SafeLink>
        <div className="flex flex-wrap items-center gap-2 text-k-meta text-[var(--k-mut)] mt-0.5">
          <span className="truncate max-w-[220px]">{bookmark.url}</span>
          {created && <span className="text-k-time tabular-nums">{created}</span>}
          <span>{formatUsage(bookmark)}</span>
          {bookmark.tags.map((tag) => (
            <Chip key={tag} kind="label" hue={hueOf(tag)}>
              {tag}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {href && (
          <SafeLink
            href={href}
            title="Open"
            className="p-1.5 text-[var(--k-mut)] hover:text-[var(--k-fg)] transition-colors"
          >
            <ExternalLink size={16} strokeWidth={1.7} />
          </SafeLink>
        )}
        {onEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            title="Edit title and link"
            aria-label="Edit"
            className="p-1.5 text-[var(--k-mut)] hover:text-[var(--k-fg)] transition-colors"
          >
            <Pencil size={16} strokeWidth={1.7} />
          </button>
        )}
        {onTogglePin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin();
            }}
            title={bookmark.pinned ? 'Unpin from the start page' : 'Pin to the start page'}
            aria-pressed={bookmark.pinned}
            className={cn(
              'p-1.5 transition-colors',
              bookmark.pinned
                ? 'text-[var(--k-fg2)] hover:text-[var(--k-fg)]'
                : 'text-[var(--k-mut)] hover:text-[var(--k-fg)]',
            )}
          >
            <Pin size={16} strokeWidth={1.7} fill={bookmark.pinned ? 'currentColor' : 'none'} />
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            title="Delete"
            aria-label="Delete"
            className="p-1.5 text-[var(--k-mut)] hover:text-[var(--k-bad)] transition-colors"
          >
            <Trash2 size={16} strokeWidth={1.7} />
          </button>
        )}
      </div>
    </div>
  );
};
