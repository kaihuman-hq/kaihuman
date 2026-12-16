import { Pressable } from 'react-native';
import { lift, useTheme } from '../theme/theme.js';
import { Icon } from '../ui/icon.js';

/** Height the round menu button takes at the top of a tab screen, margin included. */
export const MENU_BUTTON_SPACE = 64;

/** Round glass button, top left of every tab root; opens the More menu. */
export function MenuButton({ top, onPress }: { top: number; onPress: () => void }) {
  const { colors, scheme } = useTheme();
  return (
    <Pressable
      testID="menu-button"
      accessibilityRole="button"
      accessibilityLabel="Menu"
      onPress={onPress}
      style={{
        position: 'absolute',
        top: top + 8,
        left: 16,
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.dock,
        borderWidth: 1,
        borderColor: scheme === 'light' ? colors.edge : colors.separator,
        ...lift(scheme, 2),
      }}
    >
      <Icon name="menu" size={22} color={colors.label} />
    </Pressable>
  );
}
