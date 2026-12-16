import { HeaderShownContext } from 'expo-router/react-navigation';
import { createContext, type ReactNode, useContext, useEffect, useRef } from 'react';
import { Platform, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { MENU_BUTTON_SPACE } from '../navigation/menu-button.js';
import { SyncStatusBanner } from '../sync/sync-status-banner.js';
import { useTheme } from '../theme/theme.js';
import { useDockInset } from './dock-inset.js';
import { useInsets } from './insets.js';
import { KeyboardLift, keyboardScrollProps } from './keyboard.js';
import { Text } from './text.js';
import { useKeyboardVisible } from './use-keyboard.js';

export type ScreenInset = 'grouped' | 'none';

/** Lets sections know whether the screen already supplies the horizontal margin. */
export const ScreenInsetContext = createContext<ScreenInset>('none');

export function ScreenTitle({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <Text
      accessibilityRole="header"
      variant="largeTitle"
      style={{ paddingTop: 10, paddingBottom: theme.spacing.lg }}
    >
      {children}
    </Text>
  );
}

/** `December · Good morning`: the small meta line over a tab's title. */
export function heroMeta(now = new Date()): string {
  const h = now.getHours();
  const greeting = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return `${now.toLocaleDateString(undefined, { month: 'long' })} · ${greeting}`;
}

/** Brand header of a tab root: meta line, large title, a short rule, one-line summary. */
export function ScreenHero({
  title,
  eyebrow,
  summary,
  trailing,
}: {
  title: string;
  eyebrow?: string;
  summary?: string;
  trailing?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View testID="screen-hero" style={{ gap: 6, paddingBottom: 8 }}>
      <Text variant="subheadline" tone="secondary">
        {eyebrow ?? heroMeta()}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text accessibilityRole="header" variant="largeTitle" style={{ flex: 1 }}>
          {title}
        </Text>
        {trailing}
      </View>
      <View
        style={{
          width: 40,
          height: 2,
          borderRadius: 1,
          backgroundColor: colors.label,
          marginTop: 6,
        }}
      />
      {summary ? (
        <Text variant="body" tone="secondary" style={{ marginTop: 6 }}>
          {summary}
        </Text>
      ) : null}
    </View>
  );
}

export interface ScreenProps {
  children?: ReactNode;
  scroll?: boolean;
  title?: string;
  /** Tab roots: the meta line (default `Month · greeting`), summary line and a right-hand control. */
  eyebrow?: string;
  summary?: string;
  trailing?: ReactNode;
  inset?: ScreenInset;
  /** Pinned below the content (e.g. a primary action). */
  footer?: ReactNode;
  /**
   * Keep inputs reachable above the keyboard. A scrolling screen on iOS does this natively in its
   * scroll view; anything else is lifted.
   */
  keyboard?: boolean;
  /** Show the sync status line; login and capture screens turn it off. */
  syncStatus?: boolean;
  /**
   * Scroll back to the resting position whenever this changes (e.g. a new search query), so the
   * first row sits fully below the header instead of under it. Never on first render, and only if
   * the user has scrolled since.
   */
  scrollToTopKey?: string;
  /**
   * Let the scroll view inset itself for the keyboard (iOS). Turn off when the screen already
   * docks its own field above the keyboard, or the keyboard is handled twice.
   */
  keyboardInsets?: boolean;
}

export function Screen({
  children,
  scroll = true,
  title,
  eyebrow,
  summary,
  trailing,
  inset = 'grouped',
  footer,
  keyboard,
  syncStatus = true,
  scrollToTopKey,
  keyboardInsets = true,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useInsets();
  const keyboardUp = useKeyboardVisible();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The native resting offset is negative under a translucent or large-title header (UIKit sets
  // -adjustedInset) and the header height context omits the expanded large title, so guessing it
  // scrolled content under the bar. Before the first drag any reported offset is that resting one.
  const restOffset = useRef(0);
  const dragged = useRef(false);
  const lastKey = useRef(scrollToTopKey);
  useEffect(() => {
    if (lastKey.current === scrollToTopKey) return;
    lastKey.current = scrollToTopKey;
    if (!dragged.current) return;
    dragged.current = false;
    scrollRef.current?.scrollTo({ y: restOffset.current, animated: false });
  }, [scrollToTopKey]);
  const { spacing, colors } = theme;
  const margin = inset === 'grouped' ? theme.metrics.screenMargin : 0;
  // Native headers already show the title. The web preview hides tab-root headers, so only
  // a screen without a visible header draws the title inline.
  const headerShown = useContext(HeaderShownContext);
  // Under the tabs the brand hero replaces both the native header and the plain inline title.
  const dock = useDockInset();
  const hero = dock > 0 && title !== undefined && !headerShown;
  const inlineTitle = hero ? (
    <ScreenHero
      title={title}
      {...(eyebrow !== undefined && { eyebrow })}
      {...(summary !== undefined && { summary })}
      {...(trailing !== undefined && { trailing })}
    />
  ) : Platform.OS === 'web' && title && !headerShown ? (
    <ScreenTitle>{title}</ScreenTitle>
  ) : null;
  const top = hero ? insets.top + MENU_BUTTON_SPACE : spacing.sm;
  const bottom = (footer ? 0 : dock > 0 ? dock : insets.bottom) + spacing.xl;

  // A pinned footer must rise with the keyboard, so only a plain iOS scroll view skips the lift.
  const lifted = keyboard === true && (Platform.OS !== 'ios' || !scroll || footer !== undefined);
  const content = scroll ? (
    <ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentInsetAdjustmentBehavior="automatic"
      {...keyboardScrollProps(lifted || !keyboardInsets)}
      scrollEventThrottle={16}
      onScrollBeginDrag={() => {
        dragged.current = true;
      }}
      onScroll={(e) => {
        if (!dragged.current) restOffset.current = e.nativeEvent.contentOffset.y;
      }}
      keyboardDismissMode="interactive"
      contentContainerStyle={{
        paddingHorizontal: margin,
        paddingTop: top,
        paddingBottom: bottom,
        gap: spacing.md,
      }}
    >
      {inlineTitle}
      {syncStatus ? <SyncStatusBanner /> : null}
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.flex,
        { paddingHorizontal: margin, paddingTop: top, gap: spacing.md },
        footer ? null : { paddingBottom: (dock > 0 ? dock : insets.bottom) + spacing.lg },
      ]}
    >
      {inlineTitle}
      {syncStatus ? <SyncStatusBanner /> : null}
      {children}
    </View>
  );

  const body = (
    <ScreenInsetContext.Provider value={inset}>
      {content}
      {footer ? (
        <View
          style={{
            paddingHorizontal: theme.metrics.screenMargin,
            paddingTop: keyboardUp ? spacing.sm : spacing.md,
            // The home-indicator inset sits under the keyboard; keeping it left a gap above it.
            paddingBottom: keyboardUp ? spacing.sm : insets.bottom + spacing.md,
            backgroundColor: colors.background,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.separator,
          }}
        >
          {footer}
        </View>
      ) : null}
    </ScreenInsetContext.Provider>
  );

  const root = { flex: 1, backgroundColor: colors.background } as const;
  return lifted ? (
    <KeyboardLift style={root}>{body}</KeyboardLift>
  ) : (
    <View style={root}>{body}</View>
  );
}

export function useScreenInset(): ScreenInset {
  return useContext(ScreenInsetContext);
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
