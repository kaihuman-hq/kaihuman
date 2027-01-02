import { Children, createContext, isValidElement, type ReactNode, useRef } from 'react';
import {
  ActionSheetIOS,
  Alert,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  View,
} from 'react-native';
import SwipeableModule, {
  type SwipeableMethods,
  type SwipeableProps,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { type Palette, useTheme } from '../theme/theme.js';
import { haptics } from './haptics.js';
import { Icon, type IconName } from './icon.js';
import { MotionItem, MotionList, useReducedMotion } from './motion.js';
import { useScreenInset } from './screen.js';
import {
  ACTION_WIDTH,
  FULL_SWIPE_COLLAPSE_DELAY_MS,
  FULL_SWIPE_COLLAPSE_MS,
  FULL_SWIPE_SLIDE_MS,
  isFullSwipe,
  shouldRunFullSwipe,
} from './swipe-logic.js';
import { Text } from './text.js';

// NodeNext types this CJS-flagged subpath's default export as the module namespace; at runtime it
// is the component.
const ReanimatedSwipeable = SwipeableModule as unknown as (props: SwipeableProps) => ReactNode;

const ICON_TILE = 29;
const ICON_GAP = 12;

/** Whether a row is the last in its section (it then draws no separator). */
export const RowPosition = createContext<{ last: boolean }>({ last: true });
// Shared instances: a fresh object per row per render would re-render every row consumer.
const POSITION_LAST = { last: true };
const POSITION_MIDDLE = { last: false };

/** Past this many rows, per-row layout animation costs more frame time than it is worth. */
export const MAX_ANIMATED_ROWS = 30;

/** Key that follows the row, not its slot: explicit key, then a stable prop, then the index. */
function rowKey(child: ReactNode, index: number): string | number {
  if (!isValidElement(child)) return index;
  if (child.key != null) return child.key;
  const props = child.props as { id?: unknown; testID?: unknown; title?: unknown };
  for (const v of [props.id, props.testID]) {
    if (typeof v === 'string' && v) return v;
  }
  return index;
}

export interface SectionProps {
  header?: string;
  /** Count chip at the right of the title (iOS cards draw the title inside the card). */
  count?: number;
  footer?: string;
  /** Rows fade in when added, fade out when removed and let the others glide; rows need stable keys. */
  animated?: boolean;
  children?: ReactNode;
}

export function Section({ header, count, footer, animated = false, children }: SectionProps) {
  const theme = useTheme();
  const { colors, spacing, shape, metrics } = theme;
  const ios = theme.platform === 'ios';
  const grouped = useScreenInset() === 'grouped';
  const rows = Children.toArray(children);
  const inList = (nodes: ReactNode) => (animated ? <MotionList>{nodes}</MotionList> : nodes);
  // iOS cards inset themselves unless the screen already does; Android rows run edge to edge,
  // so they cancel the screen margin to keep ripples full-bleed.
  const horizontal = ios
    ? grouped
      ? 0
      : metrics.screenMargin
    : grouped
      ? -metrics.screenMargin
      : 0;

  return (
    <View style={{ marginHorizontal: horizontal, marginBottom: spacing.sm }}>
      {header && !ios ? (
        <Text
          variant="subheadline"
          weight="500"
          tone="secondary"
          accessibilityRole="header"
          style={{
            paddingHorizontal: metrics.screenMargin,
            paddingBottom: spacing.xs + 2,
            paddingTop: spacing.sm,
          }}
        >
          {count === undefined ? header : `${header} · ${count}`}
        </Text>
      ) : null}
      <View
        style={
          ios
            ? {
                backgroundColor: colors.surface,
                borderRadius: shape.lg,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: colors.edge,
                // Air above the first and below the last row; rows alone sat tight on the edge.
                paddingVertical: spacing.xs + 2,
              }
            : undefined
        }
      >
        {header && ios ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: metrics.cardInset,
              paddingTop: spacing.sm + 2,
              paddingBottom: spacing.xs,
            }}
          >
            <Text variant="headline" accessibilityRole="header" style={{ flex: 1 }}>
              {header}
            </Text>
            {count !== undefined ? (
              <View
                style={{
                  minWidth: 28,
                  height: 24,
                  paddingHorizontal: 8,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.fill,
                }}
              >
                <Text variant="caption1" weight="500" tone="secondary">
                  {count}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {inList(
          rows.map((child, index) => {
            const position = (
              <RowPosition.Provider
                // biome-ignore lint/suspicious/noArrayIndexKey: rows without a key are positional
                key={index}
                value={index === rows.length - 1 ? POSITION_LAST : POSITION_MIDDLE}
              >
                {child}
              </RowPosition.Provider>
            );
            if (!animated) return position;
            return (
              <MotionItem key={rowKey(child, index)} animate={rows.length <= MAX_ANIMATED_ROWS}>
                {position}
              </MotionItem>
            );
          }),
        )}
      </View>
      {footer ? (
        <Text
          variant="footnote"
          tone="secondary"
          style={{
            paddingHorizontal: ios ? metrics.cardInset : metrics.screenMargin,
            paddingTop: spacing.xs + 2,
          }}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export interface SwipeAction {
  label: string;
  icon?: IconName;
  color?: string;
  /** Marked red in the iOS action sheet. */
  destructive?: boolean;
  /** Edge the button is revealed from when swiping; defaults to trailing. */
  side?: 'leading' | 'trailing';
  onPress: () => void;
}

const sideOf = (a: SwipeAction) => a.side ?? 'trailing';

/**
 * Buttons in reveal order, nearest the row first. The destructive action goes outermost
 * (HIG), which is the last button on the trailing edge and the first one on the leading edge.
 */
function revealOrder(actions: readonly SwipeAction[], side: 'leading' | 'trailing') {
  const mine = actions.filter((a) => sideOf(a) === side);
  const safe = mine.filter((a) => !a.destructive);
  const risky = mine.filter((a) => a.destructive);
  return side === 'trailing' ? [...safe, ...risky] : [...risky, ...safe];
}

function actionColors(c: Palette, action: SwipeAction, index: number, ios: boolean) {
  if (action.destructive) return { fill: c.danger, text: c.onDanger };
  if (action.color) return { fill: action.color, text: c.onStatus };
  // Material 3 uses tonal containers; iOS uses solid fills, the extra action neutral next to blue.
  if (!ios) return { fill: c.accentSoft, text: c.onAccentSoft };
  return index === 0
    ? { fill: c.accentFill, text: c.onAccentFill }
    : { fill: c.tabOn, text: c.label };
}

function SwipeButtons({
  actions,
  methods,
  onTrigger,
}: {
  actions: readonly SwipeAction[];
  methods: SwipeableMethods;
  onTrigger: (action: SwipeAction, methods: SwipeableMethods) => void;
}) {
  const theme = useTheme();
  const ios = theme.platform === 'ios';
  return (
    <View style={{ flexDirection: 'row' }}>
      {actions.map((action, index) => {
        const { fill, text } = actionColors(theme.colors, action, index, ios);
        return (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            testID={`swipe-action-${action.label}`}
            onPress={() => onTrigger(action, methods)}
            style={{
              width: ACTION_WIDTH,
              backgroundColor: fill,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              paddingHorizontal: 4,
            }}
          >
            {action.icon ? (
              <Icon name={action.icon} size={22} color={text} weight="semibold" />
            ) : null}
            <Text
              variant="footnote"
              weight="600"
              numberOfLines={2}
              style={{ color: text, textAlign: 'center' }}
            >
              {action.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Colour of a row's leading icon. Neutral unless the hue says something (overdue, done, selected). */
export type IconTone = 'accent' | 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export function toneColors(c: Palette, tone: IconTone): { fill: string; glyph: string } {
  if (tone === 'accent') return { fill: c.accentSoft, glyph: c.onAccentSoft };
  if (tone === 'neutral') return { fill: c.fill, glyph: c.secondaryLabel };
  if (tone === 'info') return { fill: c.accentSoft, glyph: c.onAccentSoft };
  return { fill: c[`${tone}Soft`], glyph: c[tone] };
}

/** Buzzes once when a drag crosses into (or back out of) full-swipe range. Renders nothing. */
function FullSwipeProbe({
  translation,
  width,
}: {
  translation: SharedValue<number>;
  width: SharedValue<number>;
}) {
  useAnimatedReaction(
    () => isFullSwipe(translation.get(), width.get()),
    (armed: boolean, was: boolean | null | undefined) => {
      if (armed && !was) scheduleOnRN(haptics.medium);
    },
  );
  return null;
}

/**
 * Swipe-to-reveal wrapper for rows that are not a `ListRow`; native only, pass the row as children.
 * With `fullSwipe`, dragging a long way towards the leading edge runs the outermost trailing
 * action directly: the row slides out, collapses and the action fires once it is gone.
 */
export function SwipeReveal({
  actions,
  testID,
  fullSwipe = false,
  children,
}: {
  actions: readonly SwipeAction[];
  testID?: string;
  fullSwipe?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  const ios = theme.platform === 'ios';
  const reduced = useReducedMotion();
  const ref = useRef<SwipeableMethods>(null);
  const translation = useRef<SharedValue<number> | null>(null);
  const width = useSharedValue(0);
  const rowHeight = useSharedValue(0);
  const slide = useSharedValue(0);
  const fade = useSharedValue(1);
  const collapse = useSharedValue(1);
  const leading = revealOrder(actions, 'leading');
  const trailing = revealOrder(actions, 'trailing');
  const outermost = fullSwipe ? trailing[trailing.length - 1] : undefined;

  const trigger = (action: SwipeAction, methods: SwipeableMethods) => {
    methods.close();
    if (action.destructive) haptics.warning();
    else haptics.success();
    action.onPress();
  };

  // The row may outlive the action (e.g. "mark read" in a list that keeps read items).
  const finishFullSwipe = (action: SwipeAction) => {
    action.onPress();
    setTimeout(() => {
      slide.set(0);
      fade.set(1);
      collapse.set(1);
      ref.current?.close();
    }, 80);
  };

  const runFullSwipe = (action: SwipeAction) => {
    if (action.destructive) haptics.warning();
    else haptics.success();
    if (reduced) {
      action.onPress();
      ref.current?.close();
      return;
    }
    slide.set(withTiming(-width.get(), { duration: FULL_SWIPE_SLIDE_MS }));
    fade.set(withTiming(0, { duration: FULL_SWIPE_SLIDE_MS }));
    collapse.set(
      withDelay(
        FULL_SWIPE_COLLAPSE_DELAY_MS,
        withTiming(0, { duration: FULL_SWIPE_COLLAPSE_MS }, (finished?: boolean) => {
          if (finished) scheduleOnRN(finishFullSwipe, action);
        }),
      ),
    );
  };

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slide.get() }],
    opacity: fade.get(),
    // Height is only pinned once collapsing starts; until then the row sizes itself.
    ...(collapse.get() < 1 ? { height: rowHeight.get() * collapse.get() } : null),
  }));

  return (
    <Animated.View
      style={[{ overflow: 'hidden' }, wrapStyle]}
      onLayout={(e: LayoutChangeEvent) => {
        if (collapse.get() < 1) return;
        width.set(e.nativeEvent.layout.width);
        rowHeight.set(e.nativeEvent.layout.height);
      }}
    >
      <ReanimatedSwipeable
        ref={ref}
        testID={testID}
        friction={fullSwipe ? 1 : 2}
        overshootLeft={false}
        overshootRight={fullSwipe}
        onSwipeableWillOpen={(direction) => {
          const t = translation.current?.get() ?? 0;
          if (outermost && shouldRunFullSwipe(direction, t, width.get())) {
            runFullSwipe(outermost);
          } else {
            haptics.selection();
          }
        }}
        renderLeftActions={
          leading.length
            ? (_p, _t, methods) => (
                <SwipeButtons actions={leading} methods={methods} onTrigger={trigger} />
              )
            : undefined
        }
        renderRightActions={
          trailing.length
            ? (_p, t, methods) => {
                translation.current = t;
                return (
                  <>
                    {outermost ? <FullSwipeProbe translation={t} width={width} /> : null}
                    <SwipeButtons actions={trailing} methods={methods} onTrigger={trigger} />
                  </>
                );
              }
            : undefined
        }
        childrenContainerStyle={{
          backgroundColor: ios ? theme.colors.surface : theme.colors.background,
        }}
      >
        {children}
      </ReanimatedSwipeable>
    </Animated.View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Extra content under the title/subtitle (e.g. a due badge), inside the text column. */
  meta?: ReactNode;
  value?: string;
  icon?: IconName;
  /** A control in the icon's place (e.g. a check button); wins over `icon`. */
  lead?: ReactNode;
  /** iOS: coloured tile behind the glyph. Android: tinted glyph. Overrides the two below. */
  iconTone?: IconTone;
  /** iOS: tile fill. Android: ignored (glyph stays neutral). */
  iconBackground?: string;
  /** Glyph colour; defaults to white on a custom tile, neutral otherwise. */
  iconColor?: string;
  accessory?: 'chevron' | 'check' | 'none' | ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  testID?: string;
  swipeActions?: readonly SwipeAction[];
}

/**
 * Long-press menu (ActionSheet on iOS, Alert elsewhere). The swipe reveal is a pan gesture
 * that switch and screen-reader users cannot perform, so this stays as the fallback.
 */
function showActions(title: string, actions: readonly SwipeAction[], ios: boolean) {
  if (ios && Platform.OS === 'ios') {
    const options = [...actions.map((a) => a.label), 'Cancel'];
    const destructiveIndex = actions.findIndex((a) => a.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: destructiveIndex >= 0 ? destructiveIndex : undefined,
      },
      (index) => actions[index]?.onPress(),
    );
    return;
  }
  Alert.alert(title, undefined, [
    ...actions.map((a) => ({ text: a.label, onPress: a.onPress })),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}

export function ListRow({
  title,
  subtitle,
  meta,
  value,
  icon,
  lead,
  iconTone,
  iconBackground: tileFill,
  iconColor: tileGlyph,
  accessory = 'none',
  onPress,
  onLongPress,
  destructive,
  disabled,
  testID,
  swipeActions,
}: ListRowProps) {
  const theme = useTheme();
  const { colors, spacing, metrics } = theme;
  const ios = theme.platform === 'ios';
  // Android rows run edge to edge, so there the screen margin is the text line.
  const inset = ios ? metrics.cardInset : metrics.screenMargin;
  // Disabled rows go neutral, as disabled buttons do; fading them made the text unreadable.
  const tone = disabled
    ? { fill: colors.fill, glyph: colors.tertiaryLabel }
    : iconTone
      ? toneColors(colors, iconTone)
      : undefined;
  const iconBackground = tone ? tone.fill : tileFill;
  const iconColor = tone
    ? ios
      ? tone.glyph
      : iconTone === 'accent'
        ? colors.accent
        : iconTone === 'neutral'
          ? colors.secondaryLabel
          : tone.glyph
    : tileGlyph;
  const hasActions = (swipeActions?.length ?? 0) > 0;
  const interactive = Boolean(onPress || onLongPress || hasActions) && !disabled;

  const swipeRef = useRef<SwipeableMethods>(null);
  // react-native-web has no usable native swipe; there the long-press menu is the way in.
  const swipeable = hasActions && !disabled && Platform.OS !== 'web';
  const leading = revealOrder(swipeActions ?? [], 'leading');
  const trailing = revealOrder(swipeActions ?? [], 'trailing');

  const trigger = (action: SwipeAction, methods?: SwipeableMethods) => {
    (methods ?? swipeRef.current)?.close();
    if (action.destructive) haptics.warning();
    else haptics.success();
    action.onPress();
  };

  const handleLongPress = () => {
    if (onLongPress) onLongPress();
    else if (swipeActions && hasActions) showActions(title, swipeActions, ios);
  };

  const iconNode = icon ? (
    ios ? (
      <View
        style={{
          width: ICON_TILE,
          height: ICON_TILE,
          borderRadius: 9,
          backgroundColor: iconBackground ?? colors.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon
          name={icon}
          size={17}
          color={iconColor ?? (iconBackground ? colors.onStatus : colors.secondaryLabel)}
        />
      </View>
    ) : (
      <Icon
        name={icon}
        size={24}
        color={destructive ? colors.danger : (iconColor ?? colors.secondaryLabel)}
      />
    )
  ) : null;

  const accessoryNode =
    accessory === 'none' ? null : accessory === 'chevron' ? (
      <Icon name="chevronRight" size={14} color={colors.tertiaryLabel} weight="semibold" />
    ) : accessory === 'check' ? (
      <Icon name="check" size={18} color={colors.accent} weight="semibold" />
    ) : (
      accessory
    );

  const body = (pressed: boolean) => (
    <View
      style={{
        minHeight: metrics.rowHeight,
        paddingLeft: inset,
        backgroundColor: pressed && ios ? colors.pressed : 'transparent',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: ICON_GAP,
          paddingVertical: subtitle || meta ? spacing.sm + 2 : spacing.sm,
          paddingRight: inset,
          minHeight: metrics.rowHeight,
        }}
      >
        {lead ?? iconNode}
        <View style={{ flex: 1 }}>
          <Text tone={disabled ? 'tertiary' : destructive ? 'danger' : 'primary'} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              variant={ios ? 'footnote' : 'subheadline'}
              tone={disabled ? 'tertiary' : 'secondary'}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
          {meta ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: spacing.xs + 2,
                alignSelf: 'flex-start',
                marginTop: spacing.xs,
              }}
            >
              {meta}
            </View>
          ) : null}
        </View>
        {value ? (
          <Text variant={ios ? 'body' : 'subheadline'} tone="secondary" numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {accessoryNode}
      </View>
    </View>
  );

  if (!interactive) {
    return (
      <View
        testID={testID}
        accessible={Boolean(value)}
        accessibilityLabel={value ? `${title}, ${value}` : undefined}
      >
        {body(false)}
      </View>
    );
  }

  const actionList = swipeActions ?? [];
  const pressable = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityHint={hasActions && !onLongPress ? 'Long press for more actions' : undefined}
      accessibilityActions={
        hasActions ? actionList.map((a, i) => ({ name: `swipe-${i}`, label: a.label })) : undefined
      }
      onAccessibilityAction={(event) => {
        const action = actionList[Number(event.nativeEvent.actionName.replace('swipe-', ''))];
        if (action) trigger(action);
      }}
      onPress={onPress}
      onLongPress={onLongPress || hasActions ? handleLongPress : undefined}
      testID={testID}
      android_ripple={ios ? undefined : { color: colors.pressed }}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
  if (!swipeable) return pressable;

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      testID={testID ? `${testID}-swipeable` : undefined}
      friction={2}
      overshootLeft={false}
      overshootRight={false}
      onSwipeableWillOpen={() => haptics.selection()}
      renderLeftActions={
        leading.length
          ? (_progress, _translation, methods) => (
              <SwipeButtons actions={leading} methods={methods} onTrigger={trigger} />
            )
          : undefined
      }
      renderRightActions={
        trailing.length
          ? (_progress, _translation, methods) => (
              <SwipeButtons actions={trailing} methods={methods} onTrigger={trigger} />
            )
          : undefined
      }
      // Opaque so the buttons stay hidden until the row slides away.
      childrenContainerStyle={{ backgroundColor: ios ? colors.surface : colors.background }}
    >
      {pressable}
    </ReanimatedSwipeable>
  );
}
