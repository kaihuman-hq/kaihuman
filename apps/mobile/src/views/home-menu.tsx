import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { lift, useTheme } from '../theme/theme.js';
import { gutter, radius } from '../theme/tokens.js';
import { Icon, Text } from '../ui/index.js';
import { useInsets } from '../ui/insets.js';
import { toneColors } from '../ui/list.js';
import { WORKSPACE, type WorkspaceLink } from './more-view.js';
import { CARD_GAP, CLOSE_MS, cardPose, OPEN_SPRING } from './quick-menu-motion.js';

export interface HomeMenuProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (href: string) => void;
  /** Distance from the screen bottom to the bar's top edge: the card floats above it. */
  bottomOffset: number;
}

/**
 * Long-press Home: the links of the More screen in a card that opens out of the home disc. The
 * mirror image of the ＋ menu, so it moves and closes the same way and the bar stays live.
 */
export function HomeMenu(props: HomeMenuProps) {
  const { open, onClose } = props;
  const progress = useSharedValue(0);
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
  return <HomeMenuCard {...props} progress={progress} />;
}

function HomeMenuCard({
  onClose,
  onNavigate,
  bottomOffset,
  progress,
}: HomeMenuProps & { progress: SharedValue<number> }) {
  const { colors, spacing, scheme } = useTheme();
  const insets = useInsets();
  const scrimStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.get()) }));
  const cardStyle = useAnimatedStyle(() => {
    const pose = cardPose(progress.get());
    return {
      opacity: pose.opacity,
      // The pose slides out of the ＋ on the right; Home is on the left.
      transform: [{ translateX: -pose.x }, { translateY: pose.y }, { scale: pose.scale }],
    };
  });

  return (
    <View testID="home-menu" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[
          { position: 'absolute', top: 0, left: 0, right: 0, bottom: bottomOffset },
          { backgroundColor: colors.scrim },
          scrimStyle,
        ]}
      >
        <Pressable
          testID="home-menu-scrim"
          accessibilityLabel="Close menu"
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
              transformOrigin: 'left bottom',
              ...(scheme === 'light' ? lift(scheme, 2) : null),
            },
            cardStyle,
          ]}
        >
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{
              padding: spacing.lg,
              flexDirection: 'row',
              flexWrap: 'wrap',
              rowGap: spacing.md,
            }}
            showsVerticalScrollIndicator={false}
          >
            {WORKSPACE.map((link) => (
              <HomeMenuItem
                key={link.href}
                link={link}
                onPress={() => {
                  onClose();
                  onNavigate(link.href);
                }}
              />
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </View>
  );
}

function HomeMenuItem({ link, onPress }: { link: WorkspaceLink; onPress: () => void }) {
  const { colors, spacing } = useTheme();
  const { fill, glyph } = toneColors(colors, link.tone);
  return (
    <View style={{ width: '25%', alignItems: 'center', paddingHorizontal: 2 }}>
      <Pressable
        testID={`home-menu-${link.title.toLowerCase()}`}
        accessibilityRole="button"
        accessibilityLabel={link.title}
        onPress={onPress}
        style={{ alignItems: 'center', gap: spacing.xs, alignSelf: 'stretch' }}
      >
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 17,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: fill,
          }}
        >
          <Icon name={link.icon} size={25} color={glyph} />
        </View>
        <Text variant="footnote" align="center" numberOfLines={2}>
          {link.short ?? link.title}
        </Text>
      </Pressable>
    </View>
  );
}
