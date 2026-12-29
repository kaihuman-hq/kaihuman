import { Pressable } from 'react-native';
import { useTheme } from '../theme/theme.js';
import { Glass } from '../ui/glass.js';
import { Icon } from '../ui/icon.js';

/** Height the round menu button takes at the top of a tab screen, margin included. */
export const MENU_BUTTON_SPACE = 64;

/** Round glass button, top left of every tab root; opens the More menu (Board, Ideas and the rest). */
export function MenuButton({ top, onPress }: { top: number; onPress: () => void }) {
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
        testID="menu-button"
        accessibilityRole="button"
        accessibilityLabel="Menu"
        onPress={onPress}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="menu" size={22} color={colors.label} />
      </Pressable>
    </Glass>
  );
}
