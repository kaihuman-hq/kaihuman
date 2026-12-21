import { useRouter } from 'expo-router';
import { HeaderIconButton } from '../ui/index.js';

/** Header close control for modal screens; a swipe also dismisses the iOS sheet. */
export function CloseButton() {
  const router = useRouter();
  return (
    <HeaderIconButton
      icon="close"
      accessibilityLabel="Close"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/dashboard'))}
    />
  );
}

/**
 * For `headerRight`: React Navigation calls that option as a plain function inside the header's
 * render, so passing `CloseButton` itself ran its hooks there. A screen that then replaced it with
 * a hook-free `headerRight` changed the header's hook count (React error #300).
 */
export const closeButtonHeaderRight = () => <CloseButton />;
