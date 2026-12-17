import {
  Edit,
  FileText,
  Folder,
  MoreVertical,
  Move,
  Plus,
  Search as SearchIcon,
  Trash,
  X,
} from 'lucide-preact';
import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { cn } from '../../utils';
import { Button, IconButton } from '../Atoms/Button';
import { Card, CardHeader } from '../Atoms/Card';
import { PageHeader } from '../Atoms/PageHeader';
import type { TileDef } from '../Layouts/MainApp';

const MENU_ITEM =
  'flex cursor-pointer items-center gap-2 rounded-[10px] px-3 py-2 text-k-ui transition-colors hover:bg-[var(--k-paper2)]';

// The column is the folder's contents, so its title is the folder the items live in.
const folderTitle = (items: TileDef[]) => {
  const first = items[0]?.id.toString() ?? '';
  const dir = first.slice(0, Math.max(first.lastIndexOf('/'), 0));
  return dir.split('/').pop() || 'Files';
};

const kindLabel = (tile: TileDef) => {
  if (tile.type === 'FOLDER') return 'Folder';
  const ext = tile.extension?.replace('.', '').toLowerCase();
  return ext ? `${ext} file` : 'File';
};

export interface MillerColumnProps {
  items: TileDef[];
  activeId?: string | null;
  variant: 'GRID' | 'LIST';
  onItemClick: (item: TileDef) => void;
  onDeleteFile?: (path: string) => void;
  onRenameFile?: (path: string, newPath: string) => void;
  onRenameFolder?: (path: string, newPath: string) => void;
  onRequestMove?: (path: string) => void;
  onNewFileClick?: () => void;
  onToggleQuickNote?: (path: string) => void;
  isQuickNote?: (path: string) => boolean;
}

export const MillerColumn = ({
  items,
  activeId,
  variant,
  onItemClick,
  onDeleteFile,
  onRenameFile,
  onRenameFolder,
  onRequestMove,
  onNewFileClick,
  onToggleQuickNote,
  isQuickNote,
}: MillerColumnProps) => {
  const [activeMenu, setActiveMenu] = useState<{ id: string; x: number; y: number } | null>(null);

  // Search State
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Filter items based on search
  const filteredItems = items.filter((item) =>
    item.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Close menu on click outside
  useEffect(() => {
    const handleClick = () => setActiveMenu(null);
    if (activeMenu) {
      window.addEventListener('click', handleClick);
    }
    return () => window.removeEventListener('click', handleClick);
  }, [activeMenu]);

  // Ctrl+F Handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        if (variant === 'GRID') {
          // Only valid for current view if focused? Or globally if this component is mounted?
          // Since this component is mounted when visualizing files, this should be fine.
          e.preventDefault();
          setShowSearch(true);
          setTimeout(() => searchInputRef.current?.focus(), 50);
        }
      }
      if (e.key === 'Escape' && showSearch) {
        setShowSearch(false);
        setSearchQuery('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [variant, showSearch]);

  // Shared context menu renderer (using Portal)
  const renderContextMenu = () => {
    if (!activeMenu) return null;
    const tile = items.find((i) => i.id.toString() === activeMenu.id);
    if (!tile) return null;

    const ext = tile.extension?.toLowerCase();
    const isMd = ext === '.md';

    const isFolder = tile.type === 'FOLDER';

    return createPortal(
      // biome-ignore lint/a11y/noStaticElementInteractions: context menu container
      // biome-ignore lint/a11y/useKeyWithClickEvents: context menu container
      <div
        className="fixed z-[9999] flex min-w-[140px] flex-col rounded-[14px] border border-[var(--k-edge)] bg-[var(--k-card)] p-1 text-[var(--k-fg)] shadow-[var(--k-lift-2)]"
        style={{ top: activeMenu.y, left: activeMenu.x }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: menu item */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: menu item */}
        <div
          className={MENU_ITEM}
          onClick={(e) => {
            e.stopPropagation();
            setActiveMenu(null);
            const currentName = tile.id.toString().split('/').pop() ?? tile.title;
            const newName = prompt('Rename to:', currentName);
            if (newName && newName !== currentName) {
              const parts = tile.id.toString().split('/');
              parts.pop();
              const newPath = [...parts, newName].join('/');
              if (isFolder) {
                onRenameFolder?.(tile.id.toString(), newPath);
              } else {
                onRenameFile?.(tile.id.toString(), newPath);
              }
            }
          }}
        >
          <Edit size={12} /> Rename
        </div>
        {!isFolder && (
          <>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: menu item */}
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: menu item */}
            <div
              className={MENU_ITEM}
              onClick={(e) => {
                e.stopPropagation();
                setActiveMenu(null);
                onRequestMove?.(tile.id.toString());
              }}
            >
              <Move size={12} /> Move
            </div>
            {isMd && onToggleQuickNote && isQuickNote && (
              // biome-ignore lint/a11y/noStaticElementInteractions: menu item
              // biome-ignore lint/a11y/useKeyWithClickEvents: menu item
              <div
                className={MENU_ITEM}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMenu(null);
                  onToggleQuickNote(tile.id.toString());
                }}
              >
                <FileText size={12} />{' '}
                {isQuickNote(tile.id.toString()) ? 'Remove quick note' : 'Add quick note'}
              </div>
            )}
            {/* biome-ignore lint/a11y/noStaticElementInteractions: menu item */}
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: menu item */}
            <div
              className={cn(MENU_ITEM, 'text-[var(--k-bad)]')}
              onClick={(e) => {
                e.stopPropagation();
                setActiveMenu(null);
                onDeleteFile?.(tile.id.toString());
              }}
            >
              <Trash size={12} /> Delete
            </div>
          </>
        )}
      </div>,
      document.body,
    );
  };

  const handleMenuTrigger = (e: any, id: string) => {
    e.stopPropagation();
    if (activeMenu?.id === id) {
      setActiveMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setActiveMenu({ id, x: rect.left, y: rect.bottom + 5 });
  };

  const searchBar = showSearch && (
    <div className="absolute top-4 left-1/2 z-50 w-full max-w-sm -translate-x-1/2 px-4">
      <div className="flex items-center gap-2 rounded-full border border-[var(--k-line2)] bg-[var(--k-card)] px-4 py-2 shadow-[var(--k-lift-2)]">
        <SearchIcon size={16} className="text-[var(--k-mut)]" />
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onInput={(e) => setSearchQuery(e.currentTarget.value)}
          placeholder="Filter files"
          aria-label="Filter files"
          className="flex-1 border-none bg-transparent text-k-ui text-[var(--k-fg)] outline-none placeholder:text-[var(--k-mut)]"
        />
        <IconButton
          label="Clear filter"
          size={28}
          onClick={() => {
            setSearchQuery('');
            setShowSearch(false);
          }}
        >
          <X size={16} />
        </IconButton>
      </div>
    </div>
  );

  if (variant === 'GRID') {
    return (
      <div className="relative flex h-full w-full min-w-0 flex-1 flex-col">
        {searchBar}
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="w-full max-w-[1280px] px-4 pt-4 pb-[calc(32px+var(--kh-banner-h,0px))] md:px-6 md:pt-6 min-[1280px]:px-10 min-[1280px]:pt-10">
            <PageHeader
              title={folderTitle(items)}
              actions={
                <Button kind="secondary" onClick={() => onNewFileClick?.()}>
                  <Plus size={16} /> New file
                </Button>
              }
            />
            <div className="grid content-start gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))] [grid-auto-rows:152px]">
              {filteredItems.map((tile) => {
                const id = tile.id.toString();
                const Icon = tile.type === 'FOLDER' ? Folder : FileText;
                return (
                  <Card
                    key={tile.id}
                    role="button"
                    tabIndex={0}
                    data-kind={tile.type === 'FOLDER' ? 'folder' : 'file'}
                    title={id}
                    class="cursor-pointer"
                    onClick={() => onItemClick(tile)}
                    onKeyDown={(e: KeyboardEvent) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onItemClick(tile);
                      }
                    }}
                    onContextMenu={(e: MouseEvent) => {
                      e.preventDefault();
                      setActiveMenu({ id, x: e.clientX, y: e.clientY });
                    }}
                  >
                    <CardHeader
                      title={tile.title.split('/').pop() || tile.title}
                      subtitle={kindLabel(tile)}
                      actions={
                        <IconButton
                          label="File options"
                          size={28}
                          onClick={(e: MouseEvent) => handleMenuTrigger(e, id)}
                        >
                          <MoreVertical size={16} />
                        </IconButton>
                      }
                    />
                    <div className="mt-auto text-[var(--k-mut)]">
                      <Icon size={24} aria-hidden="true" />
                    </div>
                  </Card>
                );
              })}
            </div>
            {filteredItems.length === 0 && (
              <div className="flex h-32 flex-col items-center justify-center gap-2 text-k-body text-[var(--k-mut)]">
                <span>No items found.</span>
                {searchQuery && (
                  <Button kind="ghost" size="sm" onClick={() => setSearchQuery('')}>
                    Clear search
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
        {renderContextMenu()}
      </div>
    );
  }

  return (
    <>
      <div className="flex h-full w-16 shrink-0 flex-col overflow-y-auto border-r border-[var(--k-edge)] p-2 md:w-48 lg:w-64">
        {filteredItems.map((tile) => {
          const active = activeId === tile.id;
          const Icon = tile.type === 'FOLDER' ? Folder : FileText;
          return (
            // biome-ignore lint/a11y/useSemanticElements: row holds a nested menu button
            <div
              key={tile.id}
              role="button"
              tabIndex={0}
              aria-current={active ? 'true' : undefined}
              onClick={() => onItemClick(tile)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onItemClick(tile);
                }
              }}
              className={cn(
                'group flex cursor-pointer items-center justify-between gap-2 rounded-[14px] px-3 py-2 transition-colors hover:bg-[var(--k-paper2)]',
                active && 'bg-[var(--k-paper2)]',
              )}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <Icon size={16} className="shrink-0 text-[var(--k-mut)]" aria-hidden="true" />
                <span
                  className={cn(
                    'hidden truncate text-k-row md:inline',
                    active ? 'text-[var(--k-fg)]' : 'text-[var(--k-fg2)]',
                  )}
                >
                  {tile.title}
                </span>
              </span>
              <IconButton
                label="File options"
                size={28}
                class={cn(
                  !active &&
                    activeMenu?.id !== tile.id &&
                    'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100',
                )}
                onClick={(e: MouseEvent) => handleMenuTrigger(e, tile.id.toString())}
              >
                <MoreVertical size={14} />
              </IconButton>
            </div>
          );
        })}
      </div>
      {renderContextMenu()}
    </>
  );
};
