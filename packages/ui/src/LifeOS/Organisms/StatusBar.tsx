import {
  aiStore,
  authStore,
  githubFileStore,
  githubProfileStore,
  layoutStore,
  navigationStore,
} from '@kaihuman/core';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitBranch,
  Home,
  Keyboard,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Rows3,
  Search,
} from 'lucide-preact';
import { useEffect, useRef } from 'preact/hooks';
import { cn } from '../../utils';
import { Logo } from '../Atoms/Logo';
import { Row } from '../Atoms/Row';
import { MonoLabel, MonoText } from '../Atoms/Typography';
import { activeTabForPath, defaultNavbar, NAVBAR_ITEMS } from '../navbar-items';
import { UnsyncedIndicator } from './UnsyncedIndicator';

export interface Repository {
  id: string;
  name: string;
  url?: string;
  branch?: string;
}

export interface MenuItem {
  label: string;
  onClick?: () => void;
  icon?: any;
  type?: 'REPOS' | 'WORKSPACES' | 'ACTION';
}

/** A resolved item rendered in the configurable desktop bottom navbar. */
export interface NavbarLink {
  id: string;
  label: string;
  icon?: any;
  onClick: () => void;
}

export interface StatusBarProps {
  /** The app's route; the URL only catches up after render, so the host passes it. */
  currentPath?: string;
  mode?: string;
  breadcrumbs?: string[];
  stats?: {
    label: string;
    value: string;
    options?: string[];
    onOptionSelect?: (option: string) => void;
  }[];

  // Repository (Global Context)
  currentRepository?: Repository;
  repositories?: Repository[];
  onSelectRepository?: (repo: Repository) => void;
  repositoryLabel?: string;

  // Workspace (Local Context)
  currentWorkspace?: Repository;
  workspaces?: Repository[];
  onSelectWorkspace?: (ws: Repository) => void;
  onNextWorkspace?: () => void;

  // Navigation
  onDashboardClick?: () => void;
  onFilesClick?: () => void;
  onBoardClick?: () => void;
  onWikiClick?: () => void;
  onShortcutsClick?: () => void;
  onSearchClick?: () => void;

  /** Configurable desktop nav links (ordered). Falls back to nothing when omitted. */
  navbar?: NavbarLink[];

  menuItems?: MenuItem[];
  shortcutItems?: MenuItem[];
  recentFiles?: MenuItem[];

  // Version info
  version?: {
    version: string;
    buildTime: string;
    gitHash?: string;
    full?: string;
  };
}

// ---------------------------------------------------------------------------
// Internal sub-components
// ---------------------------------------------------------------------------

interface SubViewProps {
  onClose: () => void;
  onBack: () => void;
}

interface RepoSubViewProps extends SubViewProps {
  repositories: Repository[];
  currentRepository?: Repository;
  onSelectRepository?: (repo: Repository) => void;
}

const RepoSubView = ({
  repositories,
  currentRepository,
  onSelectRepository,
  onClose,
  onBack,
}: RepoSubViewProps) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-center gap-2 mb-4">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: back button */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: back button */}
      <div
        onClick={onBack}
        className="cursor-pointer hover:text-[var(--los-accent)] flex items-center gap-1"
      >
        <ChevronLeft size={16} />
        <MonoLabel>BACK</MonoLabel>
      </div>
      <MonoLabel className="text-[var(--los-accent)] ml-auto">REPOSITORIES</MonoLabel>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {repositories.map((repo) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: repo selection
        // biome-ignore lint/a11y/useKeyWithClickEvents: repo selection
        <div
          key={repo.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelectRepository?.(repo);
            onClose();
          }}
          className={cn(
            'border p-4 cursor-pointer transition-colors flex items-center justify-between group',
            currentRepository?.id === repo.id
              ? 'border-[var(--los-accent)] bg-[var(--los-accent-dim)]'
              : 'border-[var(--los-border)] hover:border-[var(--los-fg)] hover:bg-[var(--k-paper2)]',
          )}
        >
          <div className="flex items-center gap-3">
            <GitBranch
              size={16}
              className={
                currentRepository?.id === repo.id
                  ? 'text-[var(--los-accent)]'
                  : 'text-[var(--los-muted)] group-hover:text-[var(--los-fg)]'
              }
            />
            <div className="flex flex-col">
              <MonoText
                className={
                  currentRepository?.id === repo.id
                    ? 'text-[var(--los-accent)]'
                    : 'text-[var(--los-fg)]'
                }
              >
                {repo.name}
              </MonoText>
              {repo.branch && (
                <MonoText className="text-k-chip text-[var(--los-muted)]">{repo.branch}</MonoText>
              )}
            </div>
          </div>
          {currentRepository?.id === repo.id && (
            <div className="w-2 h-2 rounded-full bg-[var(--los-accent)]" />
          )}
        </div>
      ))}
    </div>
  </div>
);

interface WorkspaceSubViewProps extends SubViewProps {
  workspaces: Repository[];
  currentWorkspace?: Repository;
  onSelectWorkspace?: (ws: Repository) => void;
}

const WorkspaceSubView = ({
  workspaces,
  currentWorkspace,
  onSelectWorkspace,
  onClose,
  onBack,
}: WorkspaceSubViewProps) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-center gap-2 mb-4">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: back button */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: back button */}
      <div
        onClick={onBack}
        className="cursor-pointer hover:text-[var(--los-accent)] flex items-center gap-1"
      >
        <ChevronLeft size={16} />
        <MonoLabel>BACK</MonoLabel>
      </div>
      <MonoLabel className="text-[var(--los-accent)] ml-auto">WORKSPACES</MonoLabel>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {workspaces.map((ws) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: workspace selection
        // biome-ignore lint/a11y/useKeyWithClickEvents: workspace selection
        <div
          key={ws.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelectWorkspace?.(ws);
            onClose();
          }}
          className={cn(
            'border p-4 cursor-pointer transition-colors flex items-center justify-between group',
            currentWorkspace?.id === ws.id
              ? 'border-[var(--los-accent)] bg-[var(--los-accent-dim)]'
              : 'border-[var(--los-border)] hover:border-[var(--los-fg)] hover:bg-[var(--k-paper2)]',
          )}
        >
          <div className="flex items-center gap-3">
            <LayoutGrid
              size={16}
              className={
                currentWorkspace?.id === ws.id
                  ? 'text-[var(--los-accent)]'
                  : 'text-[var(--los-muted)] group-hover:text-[var(--los-fg)]'
              }
            />
            <MonoText
              className={
                currentWorkspace?.id === ws.id ? 'text-[var(--los-accent)]' : 'text-[var(--los-fg)]'
              }
            >
              {ws.name}
            </MonoText>
          </div>
          {currentWorkspace?.id === ws.id && (
            <div className="w-2 h-2 rounded-full bg-[var(--los-accent)]" />
          )}
        </div>
      ))}
    </div>
  </div>
);

const SIDEBAR_ITEM =
  'h-9 px-3 flex items-center gap-3 rounded-xl text-k-ui cursor-pointer transition-all text-left';
const SIDEBAR_ITEM_ACTIVE =
  'bg-[var(--k-card)] text-[var(--k-fg)] shadow-[var(--k-shadow-card)] font-semibold';
const SIDEBAR_ITEM_IDLE = 'text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]';

/** Desktop sidebar section listing every dashboard; the active one is a raised tile. */
export const DashboardsNav = ({
  workspaces,
  currentWorkspace,
  onSelectWorkspace,
  onDashboardRoute = true,
}: {
  workspaces: Repository[];
  currentWorkspace?: Repository;
  onSelectWorkspace?: (ws: Repository) => void;
  /** False off the dashboard route: no entry is current there, so one item stays active. */
  onDashboardRoute?: boolean;
}) => {
  if (workspaces.length === 0) return null;
  return (
    <>
      <div className="px-3 pt-4 pb-1 text-k-meta text-[var(--k-mut)]">Dashboards</div>
      {workspaces.map((ws) => {
        const active = onDashboardRoute && currentWorkspace?.id === ws.id;
        return (
          <button
            key={ws.id}
            type="button"
            data-active={active || undefined}
            aria-current={active ? 'page' : undefined}
            onClick={(e) => {
              e.stopPropagation();
              onSelectWorkspace?.(ws);
            }}
            className={cn(SIDEBAR_ITEM, active ? SIDEBAR_ITEM_ACTIVE : SIDEBAR_ITEM_IDLE)}
          >
            <span className="flex-1 truncate">{ws.name}</span>
          </button>
        );
      })}
    </>
  );
};

// Items excluded from the mobile More sheet — handled by tabs
const SHEET_EXCLUDED = new Set(['Dashboard', 'Stream', 'Quick note', 'Shortcuts']);

// ---------------------------------------------------------------------------
// RecentFilesSubView
// ---------------------------------------------------------------------------

interface RecentFilesSubViewProps {
  recentFiles: MenuItem[];
  onClose: () => void;
  onBack: () => void;
}

const RecentFilesSubView = ({ recentFiles, onClose, onBack }: RecentFilesSubViewProps) => (
  <div className="flex flex-col">
    <div className="flex items-center gap-3 px-2 py-3 border-b border-[var(--los-border)]">
      <button
        type="button"
        onClick={onBack}
        className="text-[var(--los-muted)] hover:text-[var(--los-fg)] transition-colors"
      >
        <ChevronLeft size={16} />
      </button>
      <MonoLabel className="text-xs text-[var(--los-muted)]">RECENT FILES</MonoLabel>
    </div>
    {recentFiles.length === 0 ? (
      <div className="px-6 py-4">
        <MonoText className="text-sm text-[var(--los-muted)]">No recent files</MonoText>
      </div>
    ) : (
      recentFiles.map((item) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: list item
        // biome-ignore lint/a11y/useKeyWithClickEvents: list item
        <div
          key={item.label}
          onClick={() => {
            item.onClick?.();
            onClose();
          }}
          className="flex items-center px-6 h-12 cursor-pointer hover:bg-[var(--los-accent)]/5 hover:text-[var(--los-accent)] transition-colors overflow-hidden"
        >
          <MonoText className="text-sm truncate">{item.label}</MonoText>
        </div>
      ))
    )}
  </div>
);

interface ShortcutsSubViewProps {
  items: MenuItem[];
  onClose: () => void;
}

const ShortcutsSubView = ({ items, onClose }: ShortcutsSubViewProps) => (
  <div className="flex flex-col">
    {items.length === 0 ? (
      <div className="px-6 py-4">
        <MonoText className="text-sm text-[var(--los-muted)]">No shortcuts</MonoText>
      </div>
    ) : (
      items.map((item) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: list item
        // biome-ignore lint/a11y/useKeyWithClickEvents: list item
        <div
          key={item.label}
          onClick={() => {
            item.onClick?.();
            onClose();
          }}
          className="flex items-center px-6 h-12 cursor-pointer hover:bg-[var(--los-accent)]/5 hover:text-[var(--los-accent)] transition-colors"
        >
          <MonoText className="text-sm">{item.label}</MonoText>
        </div>
      ))
    )}
  </div>
);

interface MobileMoreSheetProps {
  menuItems?: MenuItem[];
  shortcutItems?: MenuItem[];
  recentFiles?: MenuItem[];
  repositories: Repository[];
  workspaces: Repository[];
  currentRepository?: Repository;
  currentWorkspace?: Repository;
  onSelectRepository?: (repo: Repository) => void;
  onSelectWorkspace?: (ws: Repository) => void;
}

const MobileMoreSheet = ({
  menuItems,
  shortcutItems,
  recentFiles,
  repositories,
  workspaces,
  currentRepository,
  currentWorkspace,
  onSelectRepository,
  onSelectWorkspace,
}: MobileMoreSheetProps) => {
  const open = navigationStore.moreSheetOpen.value;
  const sheetMode = navigationStore.sheetMode.value;

  const panelRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);

  const close = () => {
    navigationStore.moreSheetOpen.value = false;
    navigationStore.sheetMode.value = 'MENU';
  };

  const handlePointerDown = (e: PointerEvent) => {
    dragStartY.current = e.clientY;
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (dragStartY.current === null || !panelRef.current) return;
    const delta = Math.max(0, e.clientY - dragStartY.current);
    panelRef.current.style.transform = `translateY(${delta}px)`;
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (dragStartY.current === null || !panelRef.current) return;
    const delta = e.clientY - dragStartY.current;
    if (delta > 80) {
      panelRef.current.style.transform = '';
      close();
    } else {
      panelRef.current.style.transform = '';
    }
    dragStartY.current = null;
  };

  const sheetItems = (menuItems ?? []).filter((item) => !SHEET_EXCLUDED.has(item.label));
  const firstContextIdx = sheetItems.findIndex(
    (item) => item.type === 'REPOS' || item.type === 'WORKSPACES',
  );

  return (
    // Entire sheet is md:hidden — desktop uses the inline drawer
    <div className="md:hidden">
      {/* Backdrop */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: backdrop dismiss */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop dismiss */}
      <div
        className={cn(
          'fixed inset-0 z-[990] bg-black/50 transition-opacity duration-300',
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
        onClick={close}
      />

      {/* Panel */}
      <div
        ref={panelRef}
        className={cn(
          'fixed bottom-14 left-0 right-0 z-[995] bg-[var(--los-bg)] border-t border-[var(--los-border)] max-h-[60vh] overflow-y-auto transition-transform duration-300',
          open ? 'translate-y-0' : 'translate-y-full',
        )}
      >
        {/* Drag handle */}
        <div
          className="flex justify-center pt-3 pb-2 touch-none"
          onPointerDown={handlePointerDown as any}
          onPointerMove={handlePointerMove as any}
          onPointerUp={handlePointerUp as any}
        >
          <div className="w-10 h-1 rounded-full bg-[var(--los-border)]" />
        </div>

        <div className="pb-safe pb-4">
          {sheetMode === 'REPOS' && (
            <div className="px-4">
              <RepoSubView
                repositories={repositories}
                currentRepository={currentRepository}
                onSelectRepository={onSelectRepository}
                onClose={close}
                onBack={() => {
                  navigationStore.sheetMode.value = 'MENU';
                }}
              />
            </div>
          )}

          {sheetMode === 'WORKSPACES' && (
            <div className="px-4">
              <WorkspaceSubView
                workspaces={workspaces}
                currentWorkspace={currentWorkspace}
                onSelectWorkspace={onSelectWorkspace}
                onClose={close}
                onBack={() => {
                  navigationStore.sheetMode.value = 'MENU';
                }}
              />
            </div>
          )}

          {sheetMode === 'RECENT' && (
            <RecentFilesSubView
              recentFiles={recentFiles ?? []}
              onClose={close}
              onBack={() => {
                navigationStore.sheetMode.value = 'MENU';
              }}
            />
          )}

          {sheetMode === 'SHORTCUTS' && (
            <ShortcutsSubView items={shortcutItems ?? []} onClose={close} />
          )}

          {sheetMode === 'MENU' && (
            <div className="flex flex-col">
              {recentFiles && recentFiles.length > 0 && (
                <>
                  {/* biome-ignore lint/a11y/noStaticElementInteractions: menu item */}
                  {/* biome-ignore lint/a11y/useKeyWithClickEvents: menu item */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      navigationStore.sheetMode.value = 'RECENT';
                    }}
                    className="flex items-center justify-between px-6 h-12 cursor-pointer hover:bg-[var(--los-accent)]/5 hover:text-[var(--los-accent)] transition-colors"
                  >
                    <MonoText className="text-sm">Recent Files</MonoText>
                    <ChevronRight size={14} />
                  </div>
                  <div className="h-px bg-[var(--los-border)] my-1 mx-4" />
                </>
              )}
              {sheetItems.map((item, idx) => {
                const showSeparator = idx === firstContextIdx && firstContextIdx > 0;
                return (
                  <div key={item.label}>
                    {showSeparator && <div className="h-px bg-[var(--los-border)] my-1 mx-4" />}
                    {/* biome-ignore lint/a11y/noStaticElementInteractions: menu item */}
                    {/* biome-ignore lint/a11y/useKeyWithClickEvents: menu item */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.type === 'REPOS') {
                          navigationStore.sheetMode.value = 'REPOS';
                        } else if (item.type === 'WORKSPACES') {
                          navigationStore.sheetMode.value = 'WORKSPACES';
                        } else {
                          item.onClick?.();
                          close();
                        }
                      }}
                      className="flex items-center justify-between px-6 h-12 cursor-pointer hover:bg-[var(--los-accent)]/5 hover:text-[var(--los-accent)] transition-colors"
                    >
                      <MonoText className="text-sm">{item.label}</MonoText>
                      {(item.type === 'REPOS' || item.type === 'WORKSPACES') && (
                        <ChevronRight size={14} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

const BUSINESS_PROFILE = '.kh/business/business.yaml';

const ROUTES: Partial<Record<string, string>> = {
  dashboard: '/',
  files: '/files',
  board: '/board',
  tasks: '/tasks',
  shortcuts: '/shortcuts',
  wiki: '/wiki',
  knowledge: '/knowledge',
  actionLog: '/actionLog',
  ideas: '/ideas',
  business: '/business',
};

const go = (to: string) => {
  window.history.pushState({}, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

export const StatusBar = ({
  mode: _mode = 'NORMAL',
  breadcrumbs = [],
  stats = [],
  currentRepository,
  repositories = [],
  onSelectRepository,
  repositoryLabel: _repositoryLabel = 'REPOSITORY',

  currentWorkspace,
  workspaces = [],
  onSelectWorkspace,
  onNextWorkspace: _onNextWorkspace,

  onDashboardClick,
  onBoardClick,
  onSearchClick: _onSearchClick,

  navbar: navbarProp = [],

  menuItems,
  shortcutItems,
  recentFiles,
  version: _version,
  currentPath,
}: StatusBarProps) => {
  // One nav source: pages that wire no navbar get the same destinations from the shared stores.
  const remoteConfig = layoutStore.remoteConfig.value;
  const businessEnabled = githubFileStore.tree.value.some((t) => t.path === BUSINESS_PROFILE);
  const navbar: NavbarLink[] =
    navbarProp.length > 0
      ? navbarProp
      : (remoteConfig?.navbar ?? defaultNavbar(businessEnabled)).flatMap((id) => {
          const def = NAVBAR_ITEMS.find((n) => n.id === id);
          const to = ROUTES[id];
          if (!def || !to) return [];
          return [{ id, label: def.label, icon: def.icon, onClick: () => go(to) }];
        });
  const dashboardList: Repository[] =
    workspaces.length > 0
      ? workspaces
      : (remoteConfig?.dashboards.map((d) => ({ id: d.id, name: d.name })) ?? []);
  const activeDashboard: Repository | undefined =
    currentWorkspace ??
    dashboardList.find((d) => d.id === layoutStore.activeDashboardId.value) ??
    dashboardList[0];
  const selectDashboard =
    onSelectWorkspace ??
    ((ws: Repository) => {
      layoutStore.activeDashboardId.value = ws.id;
      go('/');
    });
  const path = currentPath ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const isActive = (id: string) =>
    id === 'dashboard' ? path === '/' : path === `/${id}` || path.startsWith(`/${id}/`);
  // Dashboard entries own the "current" state on the dashboard route so only one item is active.
  const dashboardsOwnHome = dashboardList.length > 0;
  const account = authStore.user.value;
  const repo = currentRepository ?? githubProfileStore.currentRepo.value;
  const repoName = repo ? ('full_name' in repo ? repo.full_name : repo.name) : undefined;
  const accountName = account?.name || account?.login || repoName || 'Not signed in';

  // Read navigation store signals (Preact auto-subscribes on .value read in render)
  const expanded = navigationStore.desktopDrawerOpen.value;
  const expandedMode = navigationStore.desktopDrawerMode.value;
  const activeTab = navigationStore.activeTab.value;
  const sheetOpen = navigationStore.moreSheetOpen.value;
  const sheetMode = navigationStore.sheetMode.value;

  // Clean up stale localStorage key from old nav mode toggle
  useEffect(() => {
    localStorage.removeItem('lifeos-statusbar-nav-mode');
  }, []);

  // Initialise activeTab from the current URL on mount
  useEffect(() => {
    const path = window.location.pathname;
    navigationStore.activeTab.value = activeTabForPath(path);
  }, []);

  const handleToggleExpand = (mode: 'MENU' | 'REPOS' | 'WORKSPACES') => {
    if (expanded && expandedMode === mode) {
      navigationStore.desktopDrawerOpen.value = false;
    } else {
      navigationStore.desktopDrawerMode.value = mode;
      navigationStore.desktopDrawerOpen.value = true;
    }
  };

  const tabClass = (tab: typeof activeTab) =>
    cn(
      'flex-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors',
      activeTab === tab ? 'text-[var(--los-accent)]' : 'text-[var(--los-muted)]',
    );

  return (
    <>
      {/* ── Desktop drawer backdrop (hidden on mobile) ─────────────────── */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: backdrop dismiss */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop dismiss */}
      <div
        className={cn(
          'hidden md:block fixed inset-0 bg-black/50 backdrop-blur-sm z-[990] transition-opacity duration-300',
          expanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
        onClick={() => {
          navigationStore.desktopDrawerOpen.value = false;
        }}
      />

      {/* ── Mobile More sheet (hidden on desktop) ──────────────────────── */}
      <MobileMoreSheet
        menuItems={menuItems}
        shortcutItems={shortcutItems}
        recentFiles={recentFiles}
        repositories={repositories}
        workspaces={workspaces}
        currentRepository={currentRepository}
        currentWorkspace={currentWorkspace}
        onSelectRepository={onSelectRepository}
        onSelectWorkspace={onSelectWorkspace}
      />

      {/* ── Status Bar Container ────────────────────────────────────────── */}
      <div
        className={cn(
          'fixed bottom-0 left-0 right-0 z-[1000] bg-[var(--los-bg)] border-t border-[var(--los-border)] h-14 shadow-2xl overflow-hidden',
          // Desktop: a sidebar on the window background, no panel edge.
          'md:top-0 md:right-auto md:bottom-0 md:h-auto md:w-[248px] md:border-0 md:shadow-none md:bg-transparent md:overflow-visible',
        )}
      >
        {/* ── Desktop menu float (hidden on mobile) ───────────────────── */}
        <div
          className={cn(
            'hidden md:block fixed left-[256px] top-3 bottom-3 w-[min(360px,calc(100vw-280px))] z-[1001] rounded-[14px] bg-[var(--k-dock)] border border-[var(--k-edge)] shadow-[var(--k-lift-2)] p-2 transition-opacity duration-200 overflow-y-auto',
            expanded ? 'opacity-100 delay-100' : 'opacity-0 pointer-events-none',
          )}
          data-menu-float
          aria-hidden={!expanded}
          inert={!expanded}
        >
          {expandedMode === 'MENU' && (
            <div className="flex flex-col gap-1">
              {(menuItems ?? []).map((item) => {
                const toSub =
                  (item.type === 'REPOS' && repositories.length > 0 && 'REPOS') ||
                  (item.type === 'WORKSPACES' && workspaces.length > 0 && 'WORKSPACES') ||
                  null;
                return (
                  <Row
                    key={item.label}
                    title={item.label || (item.type === 'REPOS' ? 'Repositories' : 'Workspaces')}
                    right={toSub ? <ChevronRight size={14} /> : undefined}
                    onClick={() => {
                      if (toSub) {
                        navigationStore.desktopDrawerMode.value = toSub;
                        return;
                      }
                      item.onClick?.();
                      navigationStore.desktopDrawerOpen.value = false;
                    }}
                  />
                );
              })}

              {recentFiles && recentFiles.length > 0 && (
                <>
                  <div className="px-4 pt-3 pb-1 text-k-meta text-[var(--k-mut)]">Recent files</div>
                  {recentFiles.map((item) => (
                    <Row
                      key={item.label}
                      title={item.label.split('/').pop()}
                      onClick={() => {
                        item.onClick?.();
                        navigationStore.desktopDrawerOpen.value = false;
                      }}
                    />
                  ))}
                </>
              )}
            </div>
          )}

          {expandedMode === 'REPOS' && (
            <RepoSubView
              repositories={repositories}
              currentRepository={currentRepository}
              onSelectRepository={onSelectRepository}
              onClose={() => {
                navigationStore.desktopDrawerOpen.value = false;
              }}
              onBack={() => {
                navigationStore.desktopDrawerMode.value = 'MENU';
              }}
            />
          )}

          {expandedMode === 'WORKSPACES' && (
            <WorkspaceSubView
              workspaces={workspaces}
              currentWorkspace={currentWorkspace}
              onSelectWorkspace={onSelectWorkspace}
              onClose={() => {
                navigationStore.desktopDrawerOpen.value = false;
              }}
              onBack={() => {
                navigationStore.desktopDrawerMode.value = 'MENU';
              }}
            />
          )}
        </div>

        {/* ── Desktop sidebar (hidden on mobile) ──────────────────────── */}
        <div className="hidden md:flex absolute inset-0 flex-col gap-1 px-3 pt-4 pb-3 min-h-0">
          {/* Search pill + round compose button */}
          <div className="flex items-center gap-2 mb-3 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                _onSearchClick?.();
              }}
              className="flex-1 min-w-0 h-10 px-3 flex items-center gap-2 rounded-full bg-[var(--los-card)] shadow-[var(--k-lift-1)] text-[var(--los-muted)] text-sm cursor-pointer"
            >
              <Search size={14} />
              <span className="flex-1 text-left">Search</span>
              <kbd className="text-k-chip px-1.5 rounded bg-[var(--los-hover)]">/</kbd>
            </button>
            <button
              type="button"
              title="New note"
              aria-label="New note"
              onClick={(e) => {
                e.stopPropagation();
                window.history.pushState({}, '', '/new');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="shrink-0 w-10 h-10 flex items-center justify-center rounded-full bg-[var(--los-cta)] text-[var(--los-on-cta)] shadow-[var(--k-lift-2)] cursor-pointer"
            >
              <Pencil size={16} />
            </button>
          </div>

          {/* Nav items: icon, label, active = raised tile */}
          <nav className="flex flex-col gap-0.5 overflow-y-auto min-h-0">
            {navbar.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.id) && !(dashboardsOwnHome && link.id === 'dashboard');
              return (
                <button
                  key={link.id}
                  type="button"
                  data-active={active || undefined}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    link.onClick();
                  }}
                  className={cn(SIDEBAR_ITEM, active ? SIDEBAR_ITEM_ACTIVE : SIDEBAR_ITEM_IDLE)}
                >
                  {Icon && <Icon size={16} strokeWidth={1.7} className="shrink-0" />}
                  <span className="flex-1 truncate">{link.label}</span>
                </button>
              );
            })}
            <DashboardsNav
              workspaces={dashboardList}
              currentWorkspace={activeDashboard}
              onSelectWorkspace={selectDashboard}
              onDashboardRoute={path === '/'}
            />
            <div className="px-3 pt-4 pb-1 text-k-meta text-[var(--k-mut)]">More</div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleExpand('MENU');
              }}
              className={cn(
                SIDEBAR_ITEM,
                expanded && expandedMode === 'MENU' ? SIDEBAR_ITEM_ACTIVE : SIDEBAR_ITEM_IDLE,
              )}
            >
              <Logo size={16} className="shrink-0" />
              <span className="flex-1 truncate">kaihuman menu</span>
              <MoreHorizontal size={14} />
            </button>
            {breadcrumbs.length > 0 && (
              <div className="px-3 pt-3 text-k-meta text-[var(--k-mut)] truncate">
                {breadcrumbs.join(' / ')}
              </div>
            )}
          </nav>

          <div className="flex-1" />

          {/* AI pill docked above the account row */}
          <div className="flex flex-col gap-1 shrink-0">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="px-3 flex items-center justify-between text-k-meta text-[var(--k-mut)]"
              >
                <span>{stat.label}</span>
                <span>{stat.value}</span>
              </div>
            ))}
            <div className="flex items-center gap-2 px-1 pb-1">
              <UnsyncedIndicator />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  aiStore.togglePanel();
                }}
                title={
                  aiStore.isConnected.value
                    ? 'Local AI Connected (Click to close)'
                    : 'Local AI Disconnected (Click to connect)'
                }
                className="ml-auto h-7 px-3 flex items-center gap-2 rounded-full bg-[var(--k-card)] shadow-[var(--k-shadow-card)] text-k-meta cursor-pointer"
              >
                <span
                  className={cn(
                    'w-1.5 h-1.5 rounded-full',
                    aiStore.isConnected.value ? 'bg-[var(--k-fg)]' : 'bg-[var(--k-mut)]',
                  )}
                />
                AI
              </button>
            </div>
            <button
              type="button"
              title="Change repository"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleExpand('REPOS');
              }}
              className="h-12 px-2 flex items-center gap-3 rounded-xl hover:bg-[var(--k-paper2)] cursor-pointer text-left"
            >
              {account?.avatar_url ? (
                <img src={account.avatar_url} alt="" className="size-7 shrink-0 rounded-full" />
              ) : (
                <span className="size-7 shrink-0 rounded-full bg-[var(--k-pane)] text-[var(--k-fg2)] flex items-center justify-center text-k-meta font-semibold">
                  {
                    accountName
                      .slice(0, 1)
                      .toUpperCase() // guard-ok: avatar initial
                  }
                </span>
              )}
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="text-k-ui truncate text-[var(--k-fg)]">{accountName}</span>
                <span className="text-k-meta truncate text-[var(--k-mut)]">
                  {repoName ?? 'github.com'}
                </span>
              </span>
              <ChevronUp size={12} className="text-[var(--k-mut)]" />
            </button>
          </div>
        </div>

        {/* ── Mobile tab bar (hidden on desktop) ──────────────────────── */}
        <div className="flex md:hidden absolute bottom-0 left-0 right-0 h-14">
          {/* Home */}
          <button
            type="button"
            className={tabClass('HOME')}
            onClick={(e) => {
              e.stopPropagation();
              navigationStore.activeTab.value = 'HOME';
              onDashboardClick?.();
            }}
          >
            <Home size={18} />
            <MonoText className="text-k-chip">Home</MonoText>
          </button>

          {/* Stream */}
          <button
            type="button"
            className={tabClass('BOARD')}
            onClick={(e) => {
              e.stopPropagation();
              if (onBoardClick) {
                navigationStore.activeTab.value = 'BOARD';
                onBoardClick();
              }
            }}
            disabled={!onBoardClick}
          >
            <Rows3 size={18} />
            <MonoText className="text-k-chip">Stream</MonoText>
          </button>

          {/* Shortcuts */}
          <button
            type="button"
            className={cn(
              'flex-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors',
              sheetOpen && sheetMode === 'SHORTCUTS'
                ? 'text-[var(--los-accent)]'
                : 'text-[var(--los-muted)]',
            )}
            onClick={(e) => {
              e.stopPropagation();
              if (sheetOpen && sheetMode === 'SHORTCUTS') {
                navigationStore.moreSheetOpen.value = false;
              } else {
                navigationStore.activeTab.value = 'MORE';
                navigationStore.sheetMode.value = 'SHORTCUTS';
                navigationStore.moreSheetOpen.value = true;
              }
            }}
          >
            <Keyboard size={18} />
            <MonoText className="text-k-chip">Shortcuts</MonoText>
          </button>

          {/* More */}
          <button
            type="button"
            className={cn(
              'flex-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors',
              sheetOpen && sheetMode !== 'SHORTCUTS'
                ? 'text-[var(--los-accent)]'
                : 'text-[var(--los-muted)]',
            )}
            onClick={(e) => {
              e.stopPropagation();
              if (sheetOpen && sheetMode !== 'SHORTCUTS') {
                navigationStore.moreSheetOpen.value = false;
              } else {
                navigationStore.activeTab.value = 'MORE';
                navigationStore.sheetMode.value = 'MENU';
                navigationStore.moreSheetOpen.value = true;
              }
            }}
          >
            <MoreHorizontal size={18} />
            <MonoText className="text-k-chip">More</MonoText>
          </button>
        </div>
      </div>
    </>
  );
};
