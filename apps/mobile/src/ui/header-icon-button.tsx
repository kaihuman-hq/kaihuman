import { Pressable } from 'react-native';
import { useTheme } from '../theme/theme.js';
import { Icon, type IconName } from './icon.js';

export interface HeaderIconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
}

const SIZE = 34;

/**
 * Icon-only navigation bar button. It draws its own `fill` disc with a `label` glyph: on iOS 26
 * the system glass behind bar items can come out light grey in dark mode, where an accent glyph
 * all but vanished. The pair is held to 3:1 by src/theme/contrast.test.ts.
 */
export function HeaderIconButton({
  icon,
  accessibilityLabel,
  onPress,
  testID,
}: HeaderIconButtonProps) {
  const { colors, metrics } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={(metrics.hitTarget - SIZE) / 2}
      onPress={onPress}
      style={({ pressed }) => ({
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.fill,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={icon} size={20} color={colors.label} />
    </Pressable>
  );
}
