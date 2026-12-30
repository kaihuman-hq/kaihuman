import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { useTheme } from '../theme/theme.js';
import { useInsets } from '../ui/insets.js';
import { HomeMenu } from '../views/home-menu.js';
import { QuickMenu } from '../views/quick-menu.js';
import { useQuickMenu } from '../views/use-quick-menu.js';
import { AppTabBar, type AppTabBarProps, tabBarHeight } from './app-tab-bar.js';

/** Visible tabs and the route each one's root lives at. */
const TABS = [
  { name: 'dashboard', title: 'Today', href: '/dashboard' },
  { name: 'board', title: 'Board', href: '/board' },
  { name: 'ideas', title: 'Ideas', href: '/ideas' },
] as const;

/** Sign-in and first-run flows (reminder prompt included), before the app has anywhere to navigate to: no tab bar. */
const BARE_ROOTS = new Set(['login', 'onboarding', 'reminders', 'auth', 'demo']);

/**
 * Whether the root layout draws its own tab bar under `segments`. Screens inside `(tabs)` already
 * have the real one; every other screen, forms and search included, keeps the bar (forms are pushed
 * cards, not modals, which would cover it). Only sign-in and first-run stay bare.
 */
export function showsDetailTabBar(segments: readonly string[]): boolean {
  const [root] = segments;
  return !(root === undefined || root === '(tabs)' || root === 'index' || BARE_ROOTS.has(root));
}

/** `BottomTabBarProps` for a bar that sits outside the tab navigator: no tab is focused. */
export function detailBarProps(
  navigate: (href: string) => void,
  insets: AppTabBarProps['insets'],
): Pick<AppTabBarProps, 'state' | 'descriptors' | 'navigateToTab' | 'insets'> {
  const key = (name: string) => `${name}-detail`;
  return {
    state: { index: -1, routes: TABS.map((t) => ({ key: key(t.name), name: t.name })) },
    descriptors: Object.fromEntries(
      TABS.map((t) => [key(t.name), { options: { title: t.title } }]),
    ),
    // Tapping a tab from a detail view lands on that tab's root, not its last pushed screen.
    navigateToTab: (k: string) => {
      const tab = TABS.find((t) => key(t.name) === k);
      if (tab) navigate(tab.href);
    },
    insets,
  } as unknown as Pick<AppTabBarProps, 'state' | 'descriptors' | 'navigateToTab' | 'insets'>;
}

/** Links whose screen lives inside `(tabs)`. */
const inTabs = (href: string) => /^\/(board|ideas|more)(\/|$)/.test(href);

/** The tab bar and ＋ menu under every pushed screen of the root stack. */
export function DetailTabBar({ searchActive = false }: { searchActive?: boolean }) {
  const { platform } = useTheme();
  const router = useRouter();
  const insets = useInsets();
  const quick = useQuickMenu((href) => router.push(href as never));
  const menuProgress = useSharedValue(0);
  const [homeMenuOpen, setHomeMenuOpen] = useState(false);
  // `navigate` would push a second copy of the tabs on top; `dismissTo` returns to the first one.
  const bar = detailBarProps((href) => router.dismissTo(href as never), insets);

  return (
    <>
      <AppTabBar
        {...(bar as unknown as AppTabBarProps)}
        menuOpen={quick.open}
        onToggleMenu={quick.toggle}
        onCloseMenu={quick.close}
        homeMenuOpen={homeMenuOpen}
        onOpenHomeMenu={() => setHomeMenuOpen(true)}
        onCloseHomeMenu={() => setHomeMenuOpen(false)}
        onRepeatLast={quick.repeatLast}
        menuProgress={menuProgress}
        searchActive={searchActive}
        onOpenSearch={() => router.navigate('/search' as never)}
        // Search has its own field at the bottom; no second pill there.
        pill={!searchActive}
      />
      <QuickMenu
        {...quick.menu}
        progress={menuProgress}
        bottomOffset={tabBarHeight(platform, insets.bottom, !searchActive)}
      />
      <HomeMenu
        open={homeMenuOpen}
        onClose={() => setHomeMenuOpen(false)}
        onNavigate={(href) =>
          inTabs(href)
            ? router.dismissTo(href as never, { withAnchor: true })
            : router.navigate(href as never)
        }
        bottomOffset={tabBarHeight(platform, insets.bottom, !searchActive)}
      />
    </>
  );
}
