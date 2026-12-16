import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View, type ViewStyle } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { type DesignPlatform, lift, type Palette, useTheme } from '../theme/theme.js';
import { haptics, Icon, type IconName, Text } from '../ui/index.js';

/** Tabs left and right of the raised ＋ (docs/redesign decision 6). `capture` and `ideas` stay hidden routes so their links resolve. */
const LEFT = ['dashboard', 'board'] as const;
const RIGHT = ['search', 'more'] as const;

const ICONS: Record<(typeof LEFT)[number] | (typeof RIGHT)[number], IconName> = {
  dashboard: 'home',
  board: 'board',
  search: 'search',
  more: 'more',
};

export const PLUS_SIZE = 56;
/** How far the ＋ stands above the bar's top edge. */
export const PLUS_LIFT = PLUS_SIZE / 3;

/** The ＋ disc, shared with the quick menu's travelling copy so the hand-over is seamless. */
export const plusFaceStyle = (colors: Palette): ViewStyle => ({
  width: PLUS_SIZE,
  height: PLUS_SIZE,
  borderRadius: PLUS_SIZE / 2,
  alignItems: 'center',
  justifyContent: 'center',
  // Lime on ink: the one call to action of the dock.
  backgroundColor: colors.cta,
  shadowColor: colors.shadow,
  shadowOpacity: 0.18,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 6,
});

/** Height of the bar above the home indicator; the ＋ menu ends above it. */
export const tabBarHeight = (_platform: DesignPlatform, bottomInset: number): number =>
  DOCK_HEIGHT + DOCK_GAP + bottomInset;

/** The dock is a floating pill, `size.dock` high, with a small gap to the screen edge. */
const DOCK_HEIGHT = 58;
const DOCK_GAP = 6;

export interface AppTabBarProps extends BottomTabBarProps {
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  /** Long-press ＋: run the last quick action without opening the menu. */
  onRepeatLast: () => void;
  /** Quick menu progress (0 closed … 1 open); the ＋ hides while the menu's own ＋ is travelling. */
  menuProgress: SharedValue<number>;
  /** Search is a root-stack screen, not a tab route: the bar opens it and marks it when it is on top. */
  searchActive: boolean;
  onOpenSearch: () => void;
}

/**
 * The app's tab bar on every platform: Today · Board · ＋ · Search · More, drawn as a UITabBar on iOS
 * and an M3 NavigationBar on Android. `NativeTabs` cannot raise a centre button or report a long-press.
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
}: AppTabBarProps) {
  const { colors, platform, scheme } = useTheme();

  const tab = (name: keyof typeof ICONS) => {
    const isSearch = name === 'search';
    const index = state.routes.findIndex((r) => r.name === name);
    const route = state.routes[index];
    if (!route && !isSearch) return null;
    const focused = (isSearch ? searchActive : state.index === index) && !menuOpen;
    const label = isSearch ? 'Search' : (descriptors[route?.key ?? '']?.options.title ?? name);
    const icon = ICONS[name];
    return (
      <Pressable
        key={name}
        testID={`tab-${name}`}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={() => {
          if (menuOpen) onCloseMenu();
          if (isSearch) onOpenSearch();
          else if (route) navigateToTab(route.key);
        }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        {/* Active tab: a rounded tile in `tabOn`, glyph in ink; inactive glyphs are muted. */}
        <View
          style={{
            width: 76,
            maxWidth: '100%',
            height: 50,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            backgroundColor: focused ? colors.tabOn : 'transparent',
          }}
        >
          <Icon name={icon} size={22} color={focused ? colors.label : colors.tertiaryLabel} />
          <Text
            style={{
              fontSize: 10,
              lineHeight: 12,
              fontWeight: '500',
              color: focused ? colors.label : colors.tertiaryLabel,
            }}
          >
            {label}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View
      style={{
        height: tabBarHeight(platform, insets.bottom),
        paddingBottom: insets.bottom + DOCK_GAP,
        paddingHorizontal: 16,
        backgroundColor: colors.background,
      }}
    >
      {/* Floating pill: `dock` fill, hairline edge, level-2 lift. */}
      <View
        accessibilityRole="tablist"
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: 999,
          paddingHorizontal: 6,
          backgroundColor: colors.dock,
          borderWidth: 1,
          borderColor: scheme === 'light' ? colors.edge : colors.separator,
          ...lift(scheme, 2),
        }}
      >
        {LEFT.map(tab)}
        <PlusButton
          open={menuOpen}
          progress={menuProgress}
          onPress={onToggleMenu}
          onLongPress={onRepeatLast}
        />
        {RIGHT.map(tab)}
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
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Animated.View style={[{ marginTop: -PLUS_LIFT }, handOver]}>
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
          <Icon name="add" size={28} color={colors.onCta} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
