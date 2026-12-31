import { useRouter, useSegments } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useState } from 'react';
import { View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { AppTabBar, tabBarHeight } from '../../src/navigation/app-tab-bar.js';
import { MenuBackButton, MenuButton, menuBackFallback } from '../../src/navigation/menu-button.js';
import { useTheme } from '../../src/theme/theme.js';
import { DockInsetContext } from '../../src/ui/dock-inset.js';
import { useInsets } from '../../src/ui/insets.js';
import { HomeMenu } from '../../src/views/home-menu.js';
import { QuickMenu } from '../../src/views/quick-menu.js';
import { useQuickMenu } from '../../src/views/use-quick-menu.js';

/**
 * JS tabs with a floating custom bar on every platform: `NativeTabs` cannot draw the search pill
 * with its ＋ or report the ＋ long-press.
 */
export default function TabsLayout() {
  const { colors, platform } = useTheme();
  const router = useRouter();
  const insets = useInsets();
  const segments = useSegments() as string[];
  // Only a tab's root draws the round menu button; pushed details have their own header.
  const isRoot = segments.length <= 2 && segments[1] !== 'more';
  const quick = useQuickMenu((href) => router.push(href as never));
  // One progress drives the sheet, the travelling ＋ and the tab bar ＋'s hand-over.
  const menuProgress = useSharedValue(0);
  const [homeMenuOpen, setHomeMenuOpen] = useState(false);

  return (
    <View style={{ flex: 1 }}>
      <DockInsetContext.Provider value={tabBarHeight(platform, insets.bottom)}>
        <Tabs
          screenOptions={{
            headerShown: false,
            sceneStyle: { backgroundColor: colors.background },
            // Content scrolls under the floating dock and search pill.
            tabBarStyle: { position: 'absolute', left: 0, right: 0, bottom: 0 },
          }}
          tabBar={(props) => (
            <AppTabBar
              {...props}
              // Switching to the tab keeps the screen last pushed in it (and does nothing when the
              // tab is already focused), so also pop its stack to the dashboard.
              navigateToTab={(key) => {
                props.navigateToTab(key);
                router.dismissTo('/dashboard');
              }}
              menuOpen={quick.open}
              onToggleMenu={quick.toggle}
              onCloseMenu={quick.close}
              homeMenuOpen={homeMenuOpen}
              onOpenHomeMenu={() => setHomeMenuOpen(true)}
              onCloseHomeMenu={() => setHomeMenuOpen(false)}
              onRepeatLast={quick.repeatLast}
              menuProgress={menuProgress}
              searchActive={false}
              onOpenSearch={() => router.push('/search')}
              floating
            />
          )}
        >
          <Tabs.Screen name="dashboard" options={{ title: 'Today' }} />
          <Tabs.Screen name="board" options={{ title: 'Board' }} />
          {/* Kept as a route so /capture links still resolve; the ＋ menu replaced its tab. */}
          <Tabs.Screen name="capture" options={{ title: 'Capture', href: null }} />
          {/* Kept as a route (links resolve, the Board+Tasks merge owns it); Search took its tab. */}
          <Tabs.Screen name="tasks" options={{ title: 'Tasks', href: null }} />
          <Tabs.Screen name="ideas" options={{ title: 'Ideas' }} />
          {/* The round menu button opens it; the dock draws no tab for it. */}
          <Tabs.Screen name="more" options={{ title: 'More' }} />
        </Tabs>
      </DockInsetContext.Provider>
      {isRoot ? <MenuButton top={insets.top} onPress={() => router.push('/more')} /> : null}
      {segments[1] === 'more' ? (
        <MenuBackButton
          top={insets.top}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace(menuBackFallback(segments))
          }
        />
      ) : null}
      <QuickMenu
        {...quick.menu}
        progress={menuProgress}
        bottomOffset={tabBarHeight(platform, insets.bottom)}
      />
      <HomeMenu
        open={homeMenuOpen}
        onClose={() => setHomeMenuOpen(false)}
        onNavigate={(href) => router.push(href as never, { withAnchor: true })}
        bottomOffset={tabBarHeight(platform, insets.bottom)}
      />
    </View>
  );
}
