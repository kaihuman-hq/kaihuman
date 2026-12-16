import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View, type ViewStyle } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { type DesignPlatform, lift, type Palette, useTheme } from '../theme/theme.js';
import { haptics, Icon, type IconName, Text } from '../ui/index.js';

/** Round icon-only tabs; `capture` and `tasks` stay hidden routes so their links resolve. */
const TABS = ['dashboard', 'board', 'ideas'] as const;

const ICONS: Record<(typeof TABS)[number], IconName> = {
  dashboard: 'home',
  board: 'board',
  ideas: 'ideas',
};

export const PLUS_SIZE = 44;
/** Floating chrome, bottom up: gap to the screen edge, the tab dock, a gap, the search pill. */
const DOCK_HEIGHT = 60;
const DOCK_GAP = 6;
const PILL_HEIGHT = 56;
const PILL_GAP = 10;
/** Distance from the pill's top edge down to the ＋'s bottom edge (the menu's ＋ starts there). */
export const PLUS_DROP = PILL_HEIGHT - (PILL_HEIGHT - PLUS_SIZE) / 2;
/** Right edge of the pill's ＋ from the screen edge. */
export const PLUS_RIGHT = 16 + (PILL_HEIGHT - PLUS_SIZE) / 2;

/** The ＋ disc, shared with the quick menu's travelling copy so the hand-over is seamless. */
export const plusFaceStyle = (colors: Palette): ViewStyle => ({
  width: PLUS_SIZE,
  height: PLUS_SIZE,
  borderRadius: PLUS_SIZE / 2,
  alignItems: 'center',
  justifyContent: 'center',
  // Lime on ink: the one call to action of the screen.
  backgroundColor: colors.cta,
});

/** Height of the floating chrome above the home indicator; the ＋ menu ends above it. */
export const tabBarHeight = (_platform: DesignPlatform, bottomInset: number, pill = true): number =>
  DOCK_HEIGHT + DOCK_GAP + bottomInset + (pill ? PILL_HEIGHT + PILL_GAP : 0);

export interface AppTabBarProps extends BottomTabBarProps {
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  /** Long-press ＋: run the last quick action without opening the menu. */
  onRepeatLast: () => void;
  /** Quick menu progress (0 closed … 1 open); the ＋ hides while the menu's own ＋ is travelling. */
  menuProgress: SharedValue<number>;
  /** Search is a root-stack screen, not a tab route: the pill opens it. */
  searchActive: boolean;
  onOpenSearch: () => void;
  /** Draw the search pill and ＋ above the dock (off where the screen has its own search field). */
  pill?: boolean;
  /** Transparent, so content scrolls under the chrome; off where the bar sits in the layout flow. */
  floating?: boolean;
}

/**
 * The app's floating chrome on every platform: a permanent search pill with a lime ＋ above a dock of
 * round icon-only tabs (Today · Board · Ideas). `NativeTabs` cannot draw this or report a long-press.
 */
export function AppTabBar({
  state,
  descriptors,
  navigateToTab,
  insets,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onRepeatLast,
  menuProgress,
  searchActive,
  onOpenSearch,
  pill = true,
  floating = false,
}: AppTabBarProps) {
  const { colors, scheme } = useTheme();
  const glass = {
    backgroundColor: colors.dock,
    borderWidth: 1,
    borderColor: scheme === 'light' ? colors.edge : colors.separator,
    ...lift(scheme, 2),
  } as const;

  const tab = (name: (typeof TABS)[number]) => {
    const index = state.routes.findIndex((r) => r.name === name);
    const route = state.routes[index];
    if (!route) return null;
    const focused = state.index === index && !menuOpen;
    const label = descriptors[route.key]?.options.title ?? name;
    return (
      <Pressable
        key={name}
        testID={`tab-${name}`}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={() => {
          if (menuOpen) onCloseMenu();
          navigateToTab(route.key);
        }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        {/* Active tab: a rounded tile in `tabOn`; inactive glyphs are muted. No labels. */}
        <View
          style={{
            width: 64,
            height: 48,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: focused ? colors.tabOn : 'transparent',
          }}
        >
          <Icon
            name={ICONS[name]}
            size={24}
            color={focused ? colors.label : colors.tertiaryLabel}
          />
        </View>
      </Pressable>
    );
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        paddingBottom: insets.bottom + DOCK_GAP,
        paddingHorizontal: 16,
        gap: PILL_GAP,
        backgroundColor: floating ? 'transparent' : colors.background,
      }}
    >
      {pill ? (
        <View
          style={{
            height: PILL_HEIGHT,
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: 999,
            paddingHorizontal: (PILL_HEIGHT - PLUS_SIZE) / 2,
            gap: 12,
            ...glass,
          }}
        >
          <Pressable
            testID="search-pill"
            accessibilityRole="search"
            accessibilityLabel="Search"
            accessibilityState={{ selected: searchActive }}
            onPress={() => {
              if (menuOpen) onCloseMenu();
              onOpenSearch();
            }}
            style={{ flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <View
              style={{
                width: PLUS_SIZE,
                height: PLUS_SIZE,
                borderRadius: PLUS_SIZE / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.tabOn,
              }}
            >
              <Icon name="search" size={20} color={colors.secondaryLabel} />
            </View>
            <Text variant="body" tone="secondary" numberOfLines={1}>
              Search
            </Text>
          </Pressable>
          <PlusButton
            open={menuOpen}
            progress={menuProgress}
            onPress={onToggleMenu}
            onLongPress={onRepeatLast}
          />
        </View>
      ) : null}
      <View
        accessibilityRole="tablist"
        style={{
          height: DOCK_HEIGHT,
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: 999,
          paddingHorizontal: 6,
          ...glass,
        }}
      >
        {TABS.map(tab)}
      </View>
    </View>
  );
}

function PlusButton({
  open,
  progress,
  onPress,
  onLongPress,
}: {
  open: boolean;
  progress: SharedValue<number>;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { colors } = useTheme();
  // The menu draws an identical ＋ on top and moves it; this one only stands in while closed.
  const handOver = useAnimatedStyle(() => ({ opacity: progress.get() > 0 ? 0 : 1 }));
  return (
    <Animated.View style={handOver}>
      <Pressable
        testID="tab-plus"
        accessibilityRole="button"
        accessibilityLabel={open ? 'Close quick menu' : 'Quick add'}
        accessibilityHint="Long-press repeats the last quick action"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptics.light();
          onPress();
        }}
        onLongPress={() => {
          haptics.medium();
          onLongPress();
        }}
        style={plusFaceStyle(colors)}
      >
        <Icon name="add" size={26} color={colors.onCta} />
      </Pressable>
    </Animated.View>
  );
}
