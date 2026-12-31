import { Pressable } from 'react-native';
import { useTheme } from '../theme/theme.js';
import { Glass } from '../ui/glass.js';
import { Icon, type IconName } from '../ui/icon.js';

/** Round glass button at the top left of a tab screen: the menu on a root, Back below it. */
export function RoundButton({
  top,
  icon,
  label,
  testID,
  onPress,
}: {
  top: number;
  icon: IconName;
  label: string;
  testID: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Glass
      style={{
        position: 'absolute',
        top: top + 8,
        left: 16,
        width: 48,
        height: 48,
        borderRadius: 24,
      }}
    >
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name={icon} size={22} color={colors.label} />
      </Pressable>
    </Glass>
  );
}
