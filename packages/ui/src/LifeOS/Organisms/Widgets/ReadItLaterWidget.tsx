import {
  deleteAll,
  deleteAllRead,
  deleteItem,
  markAsNew,
  markAsRead,
  parseReadItLater,
  type ReadItLaterItem,
  serializeReadItLater,
} from '@kaihuman/formats';
import { Archive, Check, ExternalLink, RefreshCw, RotateCcw, Trash2 } from 'lucide-preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { cn } from '../../../utils';
import { Button, IconButton } from '../../Atoms/Button';
import { Chip, hueOf } from '../../Atoms/Chip';
import { MonoHeader, MonoText } from '../../Atoms/Typography';
import { CompactList, CompactWidgetLayout } from './CompactWidgetLayout';

interface ReadItLaterWidgetProps {
  content: string;
  mode?: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED' | 'MOBILE_COLLAPSED';
  focusMode?: 'WIDGET' | 'ARCHIVE' | 'CODE'; // Passed from parent
  onChange?: (newContent: string) => void;
}

import { readItLaterService } from './ReadItLaterService';
import { SafeLink } from './SafeLink';

export const ReadItLaterWidget = ({
  content,
  mode = 'SMALL',
  focusMode = 'WIDGET',
  onChange,
}: ReadItLaterWidgetProps) => {
  const config = useMemo(() => parseReadItLater(content), [content]);

  // Manual subscription to optimistic changes
  const [optimisticChanges, setOptimisticChanges] = useState(
    readItLaterService.optimisticChanges.value,
  );

  useEffect(() => {
    setOptimisticChanges(readItLaterService.optimisticChanges.value);
    return readItLaterService.optimisticChanges.subscribe((val) => {
      setOptimisticChanges(val);
    });
  }, []);

  const mergedItems = useMemo(() => {
    // Merge persistent config with optimistic changes
    let items = [...config.items];

    // Apply Optimistic Overrides
    items = items.map((item) => {
      const change = optimisticChanges[item.id];
      if (!change) return item;

      // If deleted, filter out later
      if (change.deleted) return { ...item, _deleted: true };

      return {
        ...item,
        status: change.status || item.status,
      };
    });

    // Filter out deleted
    // @ts-expect-error
    items = items.filter((i) => !i._deleted);

    return items.sort((a, b) => b.createdAt - a.createdAt);
  }, [config.items, optimisticChanges]);

  const newItems = mergedItems.filter((i) => i.status === 'new');
  const readItems = mergedItems.filter((i) => i.status === 'read');

  const handleMarkAsRead = (id: string) => {
    if (!onChange) return;
    readItLaterService.markAsRead(id); // Optimistic Global Update
    const newConfig = markAsRead(config, id);
    onChange(serializeReadItLater(newConfig));
  };

  const handleMarkAsNew = (id: string) => {
    if (!onChange) return;
    readItLaterService.markAsNew(id); // Optimistic Global Update
    const newConfig = markAsNew(config, id);
    onChange(serializeReadItLater(newConfig));
  };

  const handleDelete = (id: string) => {
    if (!onChange) return;
    readItLaterService.deleteItem(id); // Optimistic Global Update
    const newConfig = deleteItem(config, id);
    onChange(serializeReadItLater(newConfig));
  };

  const handleDeleteAllRead = () => {
    if (!onChange) return;
    if (confirm('Are you sure you want to delete all read items?')) {
      // Optimistic update for all read items
      readItems.forEach((i) => {
        readItLaterService.deleteItem(i.id);
      });

      const newConfig = deleteAllRead(config);
      onChange(serializeReadItLater(newConfig));
    }
  };

  const handleClearAll = () => {
    if (!onChange) return;
    const counts = `${newItems.length} unread and ${readItems.length} read`;
    if (confirm(`Clear the whole reading list — ${counts} items? This cannot be undone.`)) {
      mergedItems.forEach((i) => {
        readItLaterService.deleteItem(i.id);
      });
      onChange(serializeReadItLater(deleteAll(config)));
    }
  };

  // Small View: Only New Items
  if (mode === 'SMALL') {
    return (
      <div className="flex flex-col h-full w-full overflow-hidden">
        {newItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-[var(--k-mut)] p-4 text-center">
            <Check size={32} strokeWidth={1.7} className="mb-2 opacity-50" />
            <MonoText>All caught up</MonoText>
          </div>
        ) : (
          <div className="divide-y divide-[var(--k-edge)] overflow-y-auto">
            {newItems.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onPrimary={() => handleMarkAsRead(item.id)}
                primaryIcon={<Check size={16} strokeWidth={1.7} />}
                primaryLabel="Mark read"
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'MOBILE_COLLAPSED') {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full p-4 text-center">
        <MonoHeader className="text-k-title tabular-nums text-[var(--k-fg)] mb-1">
          {newItems.length}
        </MonoHeader>
        <MonoText className="text-k-meta text-[var(--k-mut)]">Saved items</MonoText>
      </div>
    );
  }

  if (mode === 'MOBILE_EXPANDED') {
    return (
      <CompactWidgetLayout>
        <div className="flex justify-end items-center shrink-0 pb-2">
          <MonoText className="text-k-meta text-[var(--k-mut)]">{newItems.length} items</MonoText>
        </div>

        <CompactList>
          {newItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-[var(--k-mut)] text-center">
              <Check size={32} strokeWidth={1.7} className="mb-2 opacity-50" />
              <MonoText>All caught up</MonoText>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {newItems.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  onPrimary={() => handleMarkAsRead(item.id)}
                  primaryIcon={<Check size={16} strokeWidth={1.7} />}
                  primaryLabel="Mark read"
                  compact={true}
                />
              ))}
            </div>
          )}
        </CompactList>
      </CompactWidgetLayout>
    );
  }

  // Focus View

  if (focusMode === 'ARCHIVE') {
    return (
      <div className="flex flex-col h-full w-full">
        <div className="p-2 flex justify-between items-center">
          <MonoText className="text-[var(--k-mut)] text-k-meta">
            Archived items ({readItems.length})
          </MonoText>
          {readItems.length > 0 && (
            <Button kind="danger" size="sm" onClick={handleDeleteAllRead}>
              <Trash2 size={16} strokeWidth={1.7} />
              Delete all
            </Button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--k-edge)]">
          {readItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-[var(--k-mut)]">
              <Archive size={32} strokeWidth={1.7} className="mb-2 opacity-50" />
              <MonoText>No archived items.</MonoText>
            </div>
          ) : (
            readItems.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onPrimary={() => handleMarkAsNew(item.id)}
                primaryIcon={<RotateCcw size={16} strokeWidth={1.7} />}
                primaryLabel="Mark new"
                onDelete={() => handleDelete(item.id)}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  // Default Focus Widget View (New Items)
  return (
    <div className="flex flex-col h-full w-full">
      <div className="p-2 flex justify-between items-center">
        <MonoText className="text-[var(--k-mut)] text-k-meta">
          Reading list ({newItems.length})
        </MonoText>
        {mergedItems.length > 0 && onChange && (
          <Button kind="danger" size="sm" onClick={handleClearAll}>
            <Trash2 size={16} strokeWidth={1.7} />
            Clear all
          </Button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--k-edge)]">
        {newItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-[var(--k-mut)]">
            <Check size={32} strokeWidth={1.7} className="mb-2 opacity-50" />
            <MonoText>All caught up</MonoText>
          </div>
        ) : (
          newItems.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              onPrimary={() => handleMarkAsRead(item.id)}
              primaryIcon={<Check size={16} strokeWidth={1.7} />}
              primaryLabel="Mark read"
            />
          ))
        )}
      </div>
    </div>
  );
};

const ItemRow = ({
  item,
  onPrimary,
  primaryIcon,
  primaryLabel,
  onDelete,
  compact = false,
}: {
  item: ReadItLaterItem;
  onPrimary: () => void;
  primaryIcon: any;
  primaryLabel: string;
  onDelete?: () => void;
  compact?: boolean;
}) => {
  const [primaryState, setPrimaryState] = useState<'IDLE' | 'LOADING'>('IDLE');
  const [deleteState, setDeleteState] = useState<'IDLE' | 'LOADING'>('IDLE');

  const handlePrimary = async () => {
    setPrimaryState('LOADING');
    // Simulate delay/action
    await new Promise((r) => setTimeout(r, 400));
    onPrimary();
  };

  const handleDelete = async () => {
    setDeleteState('LOADING');
    await new Promise((r) => setTimeout(r, 400));
    if (onDelete) onDelete();
  };

  return (
    <div className="py-3 px-2 group hover:bg-[var(--k-paper2)] rounded-[14px] transition-colors flex flex-col gap-3 items-start">
      <div className="w-full">
        <SafeLink href={item.url} className="block">
          <MonoText className="text-k-row text-[var(--k-fg)] whitespace-normal break-words block mb-1">
            {item.name || item.url}
          </MonoText>
        </SafeLink>
        <div className="flex items-center gap-2 text-k-meta text-[var(--k-mut)]">
          <span className="text-k-time tabular-nums">
            {new Date(item.createdAt).toLocaleDateString()}
          </span>
          {item.tags && item.tags.length > 0 && (
            <>
              <span>•</span>
              <div className="flex gap-1">
                {item.tags.map((tag) => (
                  <Chip key={tag} kind="label" hue={hueOf(tag)}>
                    {tag}
                  </Chip>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Actions - Always Horizontal below */}
      <div
        className={cn(
          'flex flex-row gap-2 mt-1 pt-2 shrink-0 w-full justify-end',
          compact ? 'py-1 mt-0' : 'pt-2',
        )}
      >
        <IconButton
          label={primaryLabel}
          size={32}
          onClick={(e) => {
            e.stopPropagation();
            handlePrimary();
          }}
          disabled={primaryState === 'LOADING'}
        >
          {primaryState === 'LOADING' ? (
            <RefreshCw size={16} strokeWidth={1.7} className="animate-spin" />
          ) : (
            primaryIcon
          )}
        </IconButton>

        {item.url && (
          <SafeLink
            href={item.url}
            title="Open"
            className="flex-none flex size-8 items-center justify-center hover:bg-[var(--k-paper2)] text-[var(--k-fg2)] rounded-full transition-colors"
          >
            <ExternalLink size={16} strokeWidth={1.7} />
          </SafeLink>
        )}

        {onDelete && (
          <IconButton
            label="Delete"
            size={32}
            onClick={(e) => {
              e.stopPropagation();
              handleDelete();
            }}
            disabled={deleteState === 'LOADING'}
          >
            {deleteState === 'LOADING' ? (
              <RefreshCw size={16} strokeWidth={1.7} className="animate-spin" />
            ) : (
              <Trash2 size={16} strokeWidth={1.7} />
            )}
          </IconButton>
        )}
      </div>
    </div>
  );
};
