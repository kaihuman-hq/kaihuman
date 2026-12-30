import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View, type ViewStyle } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { requestHome } from '../screens/dashboards.js';
import { type DesignPlatform, type Palette, useTheme } from '../theme/theme.js';
import { Glass } from '../ui/glass.js';
import { haptics, Icon, Text } from '../ui/index.js';

/** The one tab the bar draws; Board and Ideas moved to the More menu (round button, top left). */
const HOME = 'dashboard';

/** One floating row, as in iOS 26 Mail: home disc · search pill · ＋ disc, all the same height. */
const BAR_HEIGHT = 50;
const BAR_GAP = 6;
const EDGE = 16;
export const PLUS_SIZE = BAR_HEIGHT;
/** Distance from the bar's top edge down to the ＋'s bottom edge (the menu's ＋ starts there). */
export const PLUS_DROP = BAR_HEIGHT;
/** Right edge of the bar's ＋ from the screen edge. */
export const PLUS_RIGHT = EDGE;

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

/** Height of the floating chrome above the screen's bottom edge; the ＋ menu ends above it. */
export const tabBarHeight = (_platform: DesignPlatform, bottomInset: number, pill = true): number =>
  BAR_GAP + bottomInset + (pill ? BAR_HEIGHT : 0);

export interface AppTabBarProps extends BottomTabBarProps {
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  /** The More links over the home disc; long-press Home opens them. */
  homeMenuOpen: boolean;
  onOpenHomeMenu: () => void;
  onCloseHomeMenu: () => void;
  /** Long-press ＋: run the last quick action without opening the menu. */
  onRepeatLast: () => void;
  /** Quick menu progress (0 closed … 1 open); the ＋ hides while the menu's own ＋ is travelling. */
  menuProgress: SharedValue<number>;
  /** Search is a root-stack screen, not a tab route: the pill opens it. */
  searchActive: boolean;
  onOpenSearch: () => void;
  /** Draw the bar (off where the screen has its own search field: only the safe-area spacer stays). */
  pill?: boolean;
  /** Transparent, so content scrolls under the chrome; off where the bar sits in the layout flow. */
  floating?: boolean;
}

/**
 * The app's floating chrome on every platform: one glass row with Home, a search pill and the lime
 * ＋. Everything else lives behind the round menu button. `NativeTabs` cannot draw this or report a
 * long-press.
 */
export function AppTabBar({
  state,
  descriptors,
  navigateToTab,
  insets,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  homeMenuOpen,
  onOpenHomeMenu,
  onCloseHomeMenu,
  onRepeatLast,
  menuProgress,
  searchActive,
  onOpenSearch,
  pill = true,
  floating = false,
}: AppTabBarProps) {
  const { colors } = useTheme();
  const homeIndex = state.routes.findIndex((r) => r.name === HOME);
  const home = state.routes[homeIndex];
  const homeFocused = state.index === homeIndex && !menuOpen && !searchActive;

  const closeMenus = () => {
    if (menuOpen) onCloseMenu();
    if (homeMenuOpen) onCloseHomeMenu();
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        paddingBottom: insets.bottom + BAR_GAP,
        paddingHorizontal: EDGE,
        backgroundColor: floating ? 'transparent' : colors.background,
      }}
    >
      {pill ? (
        <View
          pointerEvents="box-none"
          style={{ height: BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          {home ? (
            <Glass style={disc}>
              <Pressable
                testID={`tab-${HOME}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: homeFocused }}
                accessibilityLabel={descriptors[home.key]?.options.title ?? 'Today'}
                accessibilityHint="Long-press opens the More menu"
                onPress={() => {
                  closeMenus();
                  requestHome();
                  navigateToTab(home.key);
                }}
                onLongPress={() => {
                  haptics.medium();
                  if (menuOpen) onCloseMenu();
                  onOpenHomeMenu();
                }}
                style={fill}
              >
                <Icon
                  name="home"
                  size={22}
                  color={homeFocused ? colors.label : colors.secondaryLabel}
                />
              </Pressable>
            </Glass>
          ) : null}
          <Glass style={{ flex: 1, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2 }}>
            <Pressable
              testID="search-pill"
              accessibilityRole="search"
              accessibilityLabel="Search"
              accessibilityState={{ selected: searchActive }}
              onPress={() => {
                closeMenus();
                onOpenSearch();
              }}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 16,
              }}
            >
              <Icon name="search" size={20} color={colors.secondaryLabel} />
              <Text variant="body" tone="secondary" numberOfLines={1}>
                Search
              </Text>
            </Pressable>
          </Glass>
          <PlusButton
            open={menuOpen}
            progress={menuProgress}
            onPress={() => {
              if (homeMenuOpen) onCloseHomeMenu();
              onToggleMenu();
            }}
            onLongPress={() => {
              if (homeMenuOpen) onCloseHomeMenu();
              onRepeatLast();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const disc: ViewStyle = { width: BAR_HEIGHT, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2 };
const fill: ViewStyle = { flex: 1, alignItems: 'center', justifyContent: 'center' };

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
