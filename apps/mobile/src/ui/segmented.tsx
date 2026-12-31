import { Pressable, View } from 'react-native';
import { useTheme } from '../theme/theme.js';
import { haptics } from './haptics.js';
import { Icon } from './icon.js';
import { Text } from './text.js';

export interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  testID,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  const { colors, shape } = theme;
  const ios = theme.platform === 'ios';

  const select = (next: T) => {
    if (next === value) return;
    haptics.selection();
    onChange(next);
  };

  return (
    <View
      testID={testID}
      style={
        ios
          ? { flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 999, padding: 3 }
          : {
              flexDirection: 'row',
              borderRadius: shape.pill,
              borderWidth: 1,
              borderColor: colors.separator,
              overflow: 'hidden',
            }
      }
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => select(option.value)}
            // The 28pt iOS segment extends to the 44pt minimum target.
            hitSlop={ios ? { top: 8, bottom: 8 } : undefined}
            android_ripple={ios ? undefined : { color: colors.pressed }}
            style={[
              {
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.sm,
              },
              ios
                ? {
                    height: 28,
                    borderRadius: 999,
                    // Selected looks like a selected chip; a neutral thumb was 1.1:1 on the track.
                    backgroundColor: selected ? colors.accentSoft : 'transparent',
                  }
                : {
                    height: 40,
                    backgroundColor: selected ? colors.accentSoft : 'transparent',
                    borderLeftWidth: index === 0 ? 0 : 1,
                    borderLeftColor: colors.separator,
                  },
            ]}
          >
            {/* With four options the check took the room of the label ("Mont…"); the fill stays. */}
            {!ios && selected && options.length < 4 ? (
              <Icon name="check" size={16} color={colors.onAccentSoft} />
            ) : null}
            <Text
              variant="footnote"
              weight={ios ? (selected ? '600' : '500') : '500'}
              color={selected ? colors.onAccentSoft : colors.label}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
