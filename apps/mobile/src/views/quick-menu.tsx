import { type ReactNode, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { PLUS_DROP, PLUS_RIGHT, plusFaceStyle } from '../navigation/app-tab-bar.js';
import type { QuickMenuAction } from '../screens/quick-menu.js';
import { lift, useTheme } from '../theme/theme.js';
import { gutter, radius } from '../theme/tokens.js';
import { haptics, Icon, Text } from '../ui/index.js';
import { useInsets } from '../ui/insets.js';
import { CARD_GAP, CLOSE_MS, cardPose, OPEN_SPRING, PLUS_TURN_DEG } from './quick-menu-motion.js';
import { tintColors } from './tiles/square/tone.js';

export interface QuickMenuProps {
  open: boolean;
  capture: readonly QuickMenuAction[];
  track: readonly QuickMenuAction[];
  /** Bottom row: the last action and its "used N× today" caption. */
  last: { action: QuickMenuAction; caption: string } | null;
  onRun: (action: QuickMenuAction) => void;
  onClose: () => void;
  /** Distance from the screen bottom to the search pill's top edge: the card floats above it. */
  bottomOffset: number;
  /** 0 closed … 1 open, shared with the tab bar so its ＋ hands over to the turning one. */
  progress: SharedValue<number>;
}

/**
 * The ＋ quick menu: Capture (quick-* sheets) and Track (one-tap entries from the user's tiles).
 * An overlay rather than a Modal: a floating card opens out of the ＋ (which stays in the search
 * pill and turns into the ×), the scrim dims only what is above the pill, and the dock stays live.
 */
export function QuickMenu(props: QuickMenuProps) {
  const { open, onClose, progress } = props;
  // Stays mounted through the closing fade; unmounts when it ends.
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      setMounted(true);
      progress.set(withSpring(1, OPEN_SPRING));
      return;
    }
    progress.set(
      withTiming(0, { duration: CLOSE_MS }, (finished?: boolean) => {
        'worklet';
        if (finished) scheduleOnRN(setMounted, false);
      }),
    );
  }, [open, progress]);

  if (!mounted) return null;
  return <QuickMenuCard {...props} />;
}

function QuickMenuCard({
  capture,
  track,
  last,
  onRun,
  onClose,
  bottomOffset,
  progress,
}: QuickMenuProps) {
  const { colors, spacing, scheme } = useTheme();
  const insets = useInsets();

  const scrimStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.get()) }));
  const cardStyle = useAnimatedStyle(() => {
    const pose = cardPose(progress.get());
    return {
      opacity: pose.opacity,
      transform: [{ translateX: pose.x }, { translateY: pose.y }, { scale: pose.scale }],
    };
  });
  const plusStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${PLUS_TURN_DEG * Math.min(1, progress.get())}deg` }],
  }));

  const item = (a: QuickMenuAction) => <QuickItem key={a.id} action={a} onRun={onRun} />;

  return (
    <View testID="quick-menu" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* Only the content above the pill is dimmed; the pill and dock stay lit and tappable. */}
      <Animated.View
        style={[
          { position: 'absolute', top: 0, left: 0, right: 0, bottom: bottomOffset },
          { backgroundColor: colors.scrim },
          scrimStyle,
        ]}
      >
        <Pressable
          testID="quick-menu-scrim"
          accessibilityLabel="Close quick menu"
          onPress={onClose}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: insets.top + spacing.md,
          left: gutter,
          right: gutter,
          bottom: bottomOffset + CARD_GAP,
          justifyContent: 'flex-end',
        }}
      >
        <Animated.View
          accessibilityViewIsModal
          style={[
            {
              flexShrink: 1,
              backgroundColor: colors.surface,
              borderRadius: radius.drawer,
              borderWidth: 1,
              borderColor: colors.edge,
              overflow: 'hidden',
              // Grows out of its bottom-right corner, toward the ＋.
              transformOrigin: 'right bottom',
              ...(scheme === 'light' ? lift(scheme, 2) : null),
            },
            cardStyle,
          ]}
        >
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.md }}
            showsVerticalScrollIndicator={false}
          >
            <Group title="Capture">{capture.map(item)}</Group>
            {track.length > 0 ? <Group title="Track">{track.map(item)}</Group> : null}
            {last ? (
              <Pressable
                testID="quick-menu-last"
                accessibilityRole="button"
                accessibilityLabel={`${last.action.label}${last.caption ? `, ${last.caption}` : ''}`}
                onPress={() => onRun(last.action)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  marginTop: spacing.md,
                  paddingTop: spacing.md,
                  borderTopWidth: 1,
                  borderTopColor: colors.separator,
                }}
              >
                <Chip action={last.action} size={32} />
                <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                  {last.action.label}
                </Text>
                <Text variant="footnote" tone="secondary">
                  {last.caption}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>
      {/* Exactly over the pill's ＋ (which hides while this is up); it turns into the ×. */}
      <Animated.View
        style={[
          { position: 'absolute', right: PLUS_RIGHT, bottom: bottomOffset - PLUS_DROP },
          plusStyle,
        ]}
      >
        <Pressable
          testID="quick-menu-plus"
          accessibilityRole="button"
          accessibilityLabel="Close quick menu"
          onPress={() => {
            haptics.light();
            onClose();
          }}
          style={plusFaceStyle(colors)}
        >
          <Icon name="add" size={26} color={colors.onCta} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
      <Text variant="footnote" tone="tertiary">
        {title}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md }}>{children}</View>
    </View>
  );
}

function Chip({ action, size }: { action: QuickMenuAction; size: number }) {
  const theme = useTheme();
  const { fg, bg } = tintColors(theme, action.tint);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
      }}
    >
      <Icon name={action.icon} size={size * 0.45} color={fg} />
    </View>
  );
}

function QuickItem({
  action,
  onRun,
}: {
  action: QuickMenuAction;
  onRun: (action: QuickMenuAction) => void;
}) {
  const { spacing } = useTheme();
  return (
    <View style={{ width: '25%', alignItems: 'center', paddingHorizontal: 2 }}>
      <Pressable
        testID={`quick-${action.id}`}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        onPress={() => onRun(action)}
        style={{ alignItems: 'center', gap: spacing.xs, alignSelf: 'stretch' }}
      >
        <Chip action={action} size={56} />
        <Text variant="footnote" align="center" numberOfLines={2}>
          {action.label}
        </Text>
      </Pressable>
    </View>
  );
}
