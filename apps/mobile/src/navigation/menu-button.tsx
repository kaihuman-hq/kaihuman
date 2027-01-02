import { useTheme } from '../theme/theme.js';
import { RoundButton } from './round-button.js';

/** Height the round button takes at the top of a tab screen, margin included. */
export const MENU_BUTTON_SPACE = 64;

/** On every tab root; opens the More menu (Board, Ideas and the rest). */
export function MenuButton({ top, onPress }: { top: number; onPress: () => void }) {
  return <RoundButton top={top} icon="menu" label="Menu" testID="menu-button" onPress={onPress} />;
}

/** In the menu button's place on More and its screens, which draw no native header. */
export function MenuBackButton({ top, onPress }: { top: number; onPress: () => void }) {
  const { platform } = useTheme();
  return (
    <RoundButton
      top={top}
      icon={platform === 'ios' ? 'chevronLeft' : 'arrowBack'}
      label="Back"
      testID="menu-back"
      onPress={onPress}
    />
  );
}

/** Where Back goes when a link opened the screen and there is no history to pop. */
export const menuBackFallback = (segments: readonly string[]): '/more' | '/dashboard' =>
  segments.length > 2 && segments[2] !== 'index' ? '/more' : '/dashboard';
