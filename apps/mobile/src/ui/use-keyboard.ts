import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardEvent, LayoutAnimation, Platform } from 'react-native';

/** Whether the software keyboard is up; iOS reports it before the animation so layouts move with it. */
export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setVisible(true),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/** Follow the keyboard's own curve, as `KeyboardAvoidingView` does, so a lifted view moves with it. */
function animateWith(e: KeyboardEvent) {
  if (Platform.OS !== 'ios' || !e.duration) return;
  LayoutAnimation.configureNext({
    duration: e.duration,
    update: { type: e.easing === 'keyboard' ? 'keyboard' : 'easeInEaseOut', duration: e.duration },
  });
}

/**
 * The keyboard's top edge in window coordinates, or null while it is hidden. A field that measures
 * its own place in the window can then sit exactly on the keyboard, whatever header, tab bar or
 * safe area lies between, which a `KeyboardAvoidingView` offset can only guess.
 */
export function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(() =>
    Keyboard.isVisible() ? (Keyboard.metrics()?.screenY ?? null) : null,
  );
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      animateWith(e);
      setTop(e.endCoordinates.screenY);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      animateWith(e);
      setTop(null);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return top;
}
