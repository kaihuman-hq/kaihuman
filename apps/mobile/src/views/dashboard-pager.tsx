import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { focusFilter } from '../adapters/focus-filter.js';
import { boardOverviewView } from '../components/widgets/board-overview-tile.js';
import { presentTile, type TileView } from '../components/widgets/tile-controllers.js';
import { useEnsureFeeds, useFeedSnapshot } from '../files/use-feeds.js';
import { MENU_BUTTON_SPACE } from '../navigation/menu-button.js';
import {
  type DashboardPage,
  homeRequests,
  lastDashboardId,
  rememberDashboard,
  type TileFile,
} from '../screens/dashboards.js';
import { githubContentFiles } from '../screens/file-editor-screen.js';
import { SyncIndicator } from '../sync/sync-indicator.js';
import { SyncStatusBanner } from '../sync/sync-status-banner.js';
import { useTheme } from '../theme/theme.js';
import { useDockInset } from '../ui/dock-inset.js';
import {
  Button,
  EmptyState,
  ErrorBoundary,
  errorMessage,
  haptics,
  Icon,
  InlineError,
  Text,
} from '../ui/index.js';
import { useInsets } from '../ui/insets.js';
import { Animated } from '../ui/motion.js';
import { type DashboardEditor, DashboardsSheet, EditTiles } from './dashboard-editor.js';
import { Skeleton } from './dashboard-view.js';
import { jumpSlot, pageAtOffset, pageOfSlot, slotOf } from './pager-loop.js';
import { useTodoFiles } from './tiles/board-overview-body.js';
import { dashboardSummary, type Glance, glanceOf } from './tiles/glance/index.js';
import { SquareTile, TILE_GAP, tileSide } from './tiles/square/square-tile.js';
import { tileRoute, UnsupportedTile } from './tiles/summary-tile.js';
import { useLiveNow } from './tiles/use-live-now.js';
import { useSignalValue } from './use-signal.js';

export { DASHBOARD_LINKS } from './dashboard-view.js';

const dateLine = (now: Date) =>
  now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

const PLACEHOLDER: DashboardPage = { id: 'today', name: 'Today', files: [] };

type Shown = TileFile & { tile?: TileView; failed?: string };

function Hint({ children }: { children: ReactNode }) {
  const { colors, spacing, shape } = useTheme();
  return (
    <View
      testID="dashboard-hint"
      style={{
        backgroundColor: colors.accentSoft,
        borderRadius: shape.lg,
        padding: spacing.md,
      }}
    >
      <Text variant="footnote" color={colors.onAccentSoft}>
        {children}
      </Text>
    </View>
  );
}

interface PageProps {
  page: DashboardPage;
  width: number;
  /** The list's height. On web the row of pages is as tall as its tallest page and the list clips it, so a page's scroll view never got shorter than its content and the last tiles sat under the dock. */
  height: number;
  defaulted: boolean;
  now: Date;
  loading: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onWrite: (path: string, content: string) => void | Promise<void>;
  onNavigate: (href: string) => void;
  /** Set on the current page while editing: its tiles show as an editable list. */
  edit?: { pages: readonly DashboardPage[]; editor: DashboardEditor };
  onStartEdit?: () => void;
  /** Wrap-around copy of a page: same content, but not addressable by test id. */
  clone?: boolean;
}

const Page = memo(function Page({
  page,
  width,
  height,
  defaulted,
  now,
  loading,
  error,
  onRefresh,
  onWrite,
  onNavigate,
  edit,
  onStartEdit,
  clone,
}: PageProps) {
  const { spacing, metrics } = useTheme();
  const dockInset = useDockInset();
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const insets = useInsets();
  // RSS tiles count unread items from fetched feeds, so fetch them here and redraw on arrival.
  useFeedSnapshot();
  const hasBoard = page.files.some((f) => f.path.toLowerCase().endsWith('.board-overview.json'));
  const todoFiles = useTodoFiles(hasBoard ? githubContentFiles : null, page.files);
  const shown: Shown[] = page.files.map((f) => {
    try {
      const tile = presentTile(f.path, f.content, now);
      // A board counts todos in other files, which the presenter for one file cannot see.
      return tile?.kind === 'boardoverview' && todoFiles
        ? { ...f, tile: { ...tile, view: boardOverviewView(f.content, todoFiles, now) } }
        : { ...f, tile };
    } catch (e) {
      return { ...f, failed: errorMessage(e) };
    }
  });
  useEnsureFeeds(
    shown.flatMap((f) => (f.tile?.kind === 'rss' ? f.tile.view.feeds.map((x) => x.url) : [])),
  );
  const side = tileSide(width, metrics.screenMargin);
  // Palette settings are not a glance tile (README decision 7): they live in More → Settings.
  const cells = shown.flatMap((item): { item: Shown; glance: Glance | null }[] => {
    if (item.failed !== undefined || !item.tile) return [{ item, glance: null }];
    const glance = glanceOf(
      { path: item.path, content: item.content, now, filter: focusFilter.value },
      item.tile,
    );
    return glance ? [{ item, glance }] : [];
  });
  const startEdit = onStartEdit
    ? () => {
        haptics.medium();
        onStartEdit();
      }
    : undefined;
  const renderCell = ({ item, glance }: (typeof cells)[number]) =>
    item.failed !== undefined ? (
      <InlineError what="this tile" message={item.failed} onRetry={onRefresh} />
    ) : glance ? (
      <SquareTile
        path={item.path}
        glance={glance}
        content={item.content}
        size={side}
        href={tileRoute(item.path)}
        onNavigate={onNavigate}
        onWrite={onWrite}
        {...(startEdit && { onLongPress: startEdit })}
      />
    ) : (
      <UnsupportedTile path={item.path} onOpen={() => onNavigate(`/files/${item.path}`)} />
    );

  return (
    <View
      style={height > 0 ? { width, height } : { width }}
      testID={clone ? undefined : `dashboard-page-${page.id}`}
    >
      <ScrollView
        scrollEnabled={scrollEnabled}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          paddingHorizontal: metrics.screenMargin,
          paddingTop: spacing.sm,
          paddingBottom: (dockInset || insets.bottom) + spacing.xl,
          gap: spacing.md,
        }}
      >
        {edit ? (
          <EditTiles
            page={page}
            pages={edit.pages}
            editor={edit.editor}
            onScrollEnabled={setScrollEnabled}
          />
        ) : (
          <>
            {loading ? <Skeleton /> : null}
            {!loading && error && shown.length === 0 ? (
              <EmptyState
                icon="warning"
                title="Couldn't load your tiles"
                message={error}
                action={onRefresh ? { label: 'Try again', onPress: onRefresh } : undefined}
              />
            ) : null}
            {!loading && !error && defaulted && shown.length > 0 ? (
              <Hint>
                Group tiles into dashboards in the web console; they show up here as pages.
              </Hint>
            ) : null}
            {!loading && !error && shown.length === 0 && defaulted ? (
              <EmptyState
                icon="empty"
                title="No dashboard files in this repository"
                message="Add a todo list, habit or bookmarks file and it shows up here as a tile."
              />
            ) : null}
            {!loading && !error && shown.length === 0 && !defaulted ? (
              <EmptyState
                icon="empty"
                title="No tiles on this dashboard"
                message={`Add files to ${page.name} in the web console.`}
              />
            ) : null}
            <View
              testID="dashboard-grid"
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP }}
            >
              {cells.map((cell) => (
                <View key={cell.item.path} style={{ width: cell.glance ? side : '100%' }}>
                  <ErrorBoundary what="this tile" resetKey={cell.item.content} onRetry={onRefresh}>
                    {renderCell(cell)}
                  </ErrorBoundary>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
});

function Dot({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const w = useSharedValue(on ? 18 : 7);
  useEffect(() => {
    w.set(withTiming(on ? 18 : 7, { duration: 220 }));
  }, [on, w]);
  const style = useAnimatedStyle(() => ({ width: w.get() }));
  return (
    <Animated.View
      style={[
        { height: 7, borderRadius: 4, backgroundColor: on ? colors.label : colors.control },
        style,
      ]}
    />
  );
}

/** Page dots; the current one stretches into a pill. */
function Dots({ count, index }: { count: number; index: number }) {
  const { spacing } = useTheme();
  if (count < 2) return null;
  return (
    <View
      accessible
      accessibilityLabel={`Page ${index + 1} of ${count}`}
      testID="dashboard-dots"
      style={{ flexDirection: 'row', gap: 5, paddingTop: spacing.md, paddingBottom: spacing.xs }}
    >
      {Array.from({ length: count }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: dots are positional
        <Dot key={i} on={i === index} />
      ))}
    </View>
  );
}

function DashboardMenu({
  visible,
  pages,
  index,
  onSelect,
  onEdit,
  onClose,
}: {
  visible: boolean;
  pages: DashboardPage[];
  index: number;
  onSelect: (i: number) => void;
  /** Set when editing is possible; adds the Edit row. */
  onEdit?: () => void;
  onClose: () => void;
}) {
  const { colors, spacing, shape, metrics, platform } = useTheme();
  const insets = useInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close dashboard menu"
          testID="dashboard-menu-backdrop"
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: colors.scrim,
          }}
        />
        <View
          testID="dashboard-menu"
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: shape.lg,
            borderTopRightRadius: shape.lg,
            paddingTop: spacing.sm,
            paddingHorizontal: metrics.screenMargin,
            paddingBottom: insets.bottom + spacing.md,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 36,
              height: 5,
              borderRadius: 3,
              backgroundColor: colors.separator,
            }}
          />
          <Text
            variant="headline"
            accessibilityRole="header"
            style={{ paddingVertical: spacing.md }}
          >
            Dashboards
          </Text>
          {pages.map((p, i) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={p.name}
              accessibilityState={{ selected: i === index }}
              testID={`dashboard-option-${p.id}`}
              onPress={() => onSelect(i)}
              android_ripple={platform === 'ios' ? undefined : { color: colors.pressed }}
              style={({ pressed }) => ({
                minHeight: metrics.rowHeight,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                borderRadius: shape.md,
                backgroundColor: pressed && platform === 'ios' ? colors.fill : 'transparent',
              })}
            >
              <Text variant="body" style={{ flex: 1 }} weight={i === index ? '600' : undefined}>
                {p.name}
              </Text>
              {i === index ? <Icon name="check" size={20} color={colors.accent} /> : null}
            </Pressable>
          ))}
          {onEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit dashboard"
              testID="dashboard-edit"
              onPress={onEdit}
              android_ripple={platform === 'ios' ? undefined : { color: colors.pressed }}
              style={({ pressed }) => ({
                minHeight: metrics.rowHeight,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                backgroundColor: pressed && platform === 'ios' ? colors.fill : 'transparent',
              })}
            >
              <Icon name="edit" size={20} color={colors.accent} />
              <Text variant="body" color={colors.accent}>
                Edit
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export interface DashboardPagerProps {
  pages: DashboardPage[];
  /** True when no config placed any tile, so `pages` is the single fallback page. */
  defaulted?: boolean;
  now: Date;
  loading?: boolean;
  /** Set when the last load failed; shown with a retry when there is nothing to show. */
  error?: string | null;
  /** Pull-to-refresh hook point for every page. */
  onRefresh?: () => void;
  onWrite: (path: string, content: string) => void | Promise<void>;
  /** Kept for callers; tiles that spawn files do so from their detail screen now. */
  onCreateFile?: (path: string, content: string) => Promise<void>;
  onNavigate: (href: string) => void;
  /** Turns on edit mode (Edit button and long-press on a tile). */
  editor?: DashboardEditor;
}

/** Home screen: one swipeable page per console dashboard under a fixed header. */
export function DashboardPager({
  pages,
  defaulted = false,
  now: loadedAt,
  loading = false,
  error,
  onRefresh,
  onWrite,
  onNavigate,
  editor,
}: DashboardPagerProps) {
  // `now` only seeds: the load time alone left clock tiles and the date line frozen between loads.
  const now = useLiveNow(loadedAt);
  const focus = useSignalValue(focusFilter);
  const { colors, spacing, metrics } = useTheme();
  const insets = useInsets();
  const dockInset = useDockInset();
  const { width } = useWindowDimensions();
  const [listHeight, setListHeight] = useState(0);
  const items = pages.length > 0 ? pages : [PLACEHOLDER];
  // Endless swipe: [last, ...pages, first] (see pager-loop.ts).
  const slots =
    items.length > 1
      ? [
          { page: items[items.length - 1] as DashboardPage, key: 'head', clone: true },
          ...items.map((page) => ({ page, key: page.id, clone: false })),
          { page: items[0] as DashboardPage, key: 'tail', clone: true },
        ]
      : items.map((page) => ({ page, key: page.id, clone: false }));
  const list = useRef<FlatList<(typeof slots)[number]>>(null);
  const [currentId, setCurrentId] = useState<string | null>(lastDashboardId);
  // Clones mount their content only while a drag is in flight, so a resting page is never duplicated.
  const [cloneLive, setCloneLive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dashboardsOpen, setDashboardsOpen] = useState(false);
  // Callers pass fresh closures every render; stable wrappers keep memo(Page) effective.
  const latest = useRef({ onWrite, onNavigate, onRefresh });
  latest.current = { onWrite, onNavigate, onRefresh };
  const stableWrite = useCallback(
    (path: string, content: string) => latest.current.onWrite(path, content),
    [],
  );
  const stableNavigate = useCallback((href: string) => latest.current.onNavigate(href), []);
  const stableRefresh = useCallback(() => latest.current.onRefresh?.(), []);
  const startEditing = useCallback(() => setEditing(true), []);
  const editProps = useMemo(() => (editor ? { pages: items, editor } : undefined), [items, editor]);
  const canEdit = editor !== undefined && !loading;
  const home = useSignalValue(homeRequests);
  const [seenHome, setSeenHome] = useState(home);
  // Set while rendering, so the list below remounts on the first dashboard and never on the old one.
  if (seenHome !== home) {
    setSeenHome(home);
    setCurrentId(null);
    setEditing(false);
  }
  const found = items.findIndex((p) => p.id === currentId);
  const index = found < 0 ? 0 : found;
  const current = items[index] as DashboardPage;
  const summary = useMemo(
    () =>
      dashboardSummary(
        current.files.flatMap((f) => {
          try {
            const tile = presentTile(f.path, f.content, now);
            const glance =
              tile && glanceOf({ path: f.path, content: f.content, now, filter: focus }, tile);
            return glance ? [glance] : [];
          } catch {
            // The tile itself reports what is wrong with its file.
            return [];
          }
        }),
        current.files.length,
      ),
    [current.files, now, focus],
  );

  const settle = useCallback(
    (i: number) => {
      const page = items[i];
      if (!page || page.id === current.id) return;
      setCurrentId(page.id);
      rememberDashboard(page.id);
      haptics.selection();
    },
    [items, current.id],
  );

  // Title and dots follow the live offset, so they change as soon as the next page is half visible.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    settle(pageAtOffset(e.nativeEvent.contentOffset.x, width, items.length));

  // Landing on a wrap-around clone: jump (unanimated) to the identical real page.
  const onMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const slot = Math.round(e.nativeEvent.contentOffset.x / width);
    settle(pageOfSlot(slot, items.length));
    const to = jumpSlot(slot, items.length);
    if (to !== null) list.current?.scrollToOffset({ offset: to * width, animated: false });
    setCloneLive(false);
  };

  const jumpTo = (i: number) => {
    setMenuOpen(false);
    // Set the page directly too: a programmatic scroll does not always report momentum end.
    settle(i);
    list.current?.scrollToIndex({ index: slotOf(i, items.length), animated: true });
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingTop: insets.top + (dockInset > 0 ? MENU_BUTTON_SPACE : 0),
      }}
    >
      <View style={{ paddingHorizontal: metrics.screenMargin, paddingTop: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="subheadline" tone="secondary" style={{ flex: 1 }}>
            {dateLine(now)}
          </Text>
          <SyncIndicator />
          {canEdit && editing ? (
            <Button
              label="Dashboards"
              variant="plain"
              size="small"
              onPress={() => setDashboardsOpen(true)}
              testID="dashboard-manage"
            />
          ) : null}
          {canEdit && editing ? (
            <Button
              label="Done"
              accessibilityLabel="Done editing"
              variant="filled"
              size="small"
              onPress={() => setEditing(false)}
              testID="dashboard-done"
            />
          ) : null}
        </View>
        {items.length > 1 || canEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Choose dashboard, current ${current.name}`}
            testID="dashboard-title"
            onPress={() => setMenuOpen(true)}
            // Shrink-wrapped, no hitSlop: the target is the title text and chevron only.
            style={{
              alignSelf: 'flex-start',
              maxWidth: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              minHeight: metrics.hitTarget,
            }}
          >
            <Text variant="largeTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
              {current.name}
            </Text>
            <Icon name="chevronDown" size={20} color={colors.secondaryLabel} />
          </Pressable>
        ) : (
          <Text variant="largeTitle" accessibilityRole="header" numberOfLines={1}>
            {current.name}
          </Text>
        )}
        <View
          style={{
            width: 40,
            height: 2,
            borderRadius: 1,
            backgroundColor: colors.label,
            marginVertical: spacing.sm,
          }}
        />
        <Text variant="body" tone="secondary" testID="dashboard-summary">
          {summary}
        </Text>
        <Dots count={items.length} index={index} />
        <SyncStatusBanner />
      </View>
      <FlatList
        // Remounting on resize or first real data places the list at the remembered page; on Home, at
        // the top of the first one. A scroll call would be lost: the pager can be hidden behind the
        // screen Home was pressed on.
        key={`${width}:${pages.length > 0}:${seenHome}`}
        ref={list}
        data={slots}
        horizontal
        pagingEnabled
        // Paging off while editing, so dragging a tile cannot swipe to another dashboard.
        scrollEnabled={!editing}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.key}
        initialScrollIndex={slotOf(index, items.length)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={onScroll}
        onScrollBeginDrag={() => setCloneLive(true)}
        // Only pages near the viewport render; getItemLayout keeps offsets exact for the rest.
        windowSize={3}
        initialNumToRender={1}
        scrollEventThrottle={16}
        onMomentumScrollEnd={onMomentumScrollEnd}
        style={{ flex: 1 }}
        onLayout={(e) => setListHeight(e.nativeEvent.layout.height)}
        renderItem={({ item: { page, clone } }) =>
          clone && !cloneLive ? (
            <View style={{ width }} />
          ) : (
            <Page
              page={page}
              clone={clone}
              width={width}
              height={listHeight}
              defaulted={defaulted}
              now={now}
              loading={loading}
              error={error}
              {...(onRefresh && { onRefresh: stableRefresh })}
              onWrite={stableWrite}
              onNavigate={stableNavigate}
              {...(editing && editProps && !clone && page.id === current.id && { edit: editProps })}
              {...(canEdit && !editing && { onStartEdit: startEditing })}
            />
          )
        }
      />
      {editor ? (
        <DashboardsSheet
          visible={dashboardsOpen}
          pages={items}
          editor={editor}
          onClose={() => setDashboardsOpen(false)}
        />
      ) : null}
      <DashboardMenu
        visible={menuOpen}
        pages={items}
        index={index}
        onSelect={jumpTo}
        {...(canEdit && {
          onEdit: () => {
            setMenuOpen(false);
            setEditing(true);
          },
        })}
        onClose={() => setMenuOpen(false)}
      />
    </View>
  );
}
