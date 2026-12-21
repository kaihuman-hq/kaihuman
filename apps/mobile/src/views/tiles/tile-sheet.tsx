import type { ReactNode } from 'react';
import { Alert, Modal, Pressable, ScrollView } from 'react-native';
import { useTheme } from '../../theme/theme.js';
import { ErrorBoundary, KeyboardLift, Text } from '../../ui/index.js';

/**
 * A bottom sheet for editing one thing a tile shows: scrolls its content, dismisses on a tap
 * outside or the system back gesture. Footer buttons stay pinned below the scrolling part.
 */
export function TileSheet({
  title,
  header,
  onClose,
  children,
  footer,
  testID,
}: {
  title: string;
  /** Replaces the plain title, e.g. a `FormHeader` with Cancel and a confirm action. */
  header?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
}) {
  const { colors, spacing, shape } = useTheme();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} visible>
      <KeyboardLift inModal>
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
        >
          {/* Swallows presses so taps inside the sheet do not dismiss it. */}
          <Pressable
            accessible={false}
            testID={testID}
            style={{
              backgroundColor: colors.surface,
              maxHeight: '90%',
              padding: spacing.lg,
              gap: spacing.md,
              borderTopLeftRadius: shape.lg,
              borderTopRightRadius: shape.lg,
            }}
          >
            {header ?? (
              <Text variant="headline" accessibilityRole="header" numberOfLines={2}>
                {title}
              </Text>
            )}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.sm }}
            >
              {/* Inside the Modal, so a failing form shows its error here and the sheet still closes. */}
              <ErrorBoundary what="this form">{children}</ErrorBoundary>
            </ScrollView>
            {footer}
          </Pressable>
        </Pressable>
      </KeyboardLift>
    </Modal>
  );
}

/** Asks before a destructive action: a native alert with a red confirm button. */
export function confirmDestructive(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}
