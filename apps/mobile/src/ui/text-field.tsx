import { useState } from 'react';
import {
  type KeyboardTypeOptions,
  Pressable,
  type ReturnKeyTypeOptions,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../theme/theme.js';
import { Icon } from './icon.js';
import { Text } from './text.js';

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  multiline?: boolean;
  helper?: string;
  error?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: KeyboardTypeOptions;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  /** Keep focus after return, for fields that add in bursts. */
  keepFocusOnSubmit?: boolean;
  /** Focus on mount, e.g. the main field of a capture sheet. */
  autoFocus?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Shows a one-tap clear button while the field has text. */
  clearable?: boolean;
  /** `search`: a pill with a magnifier and a clear button; the label is read out, not drawn. */
  variant?: 'field' | 'search';
  testID?: string;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  multiline,
  helper,
  error,
  autoCapitalize = 'none',
  keyboardType,
  returnKeyType,
  onSubmitEditing,
  keepFocusOnSubmit,
  autoFocus,
  onFocus,
  onBlur,
  clearable: clearableProp,
  variant = 'field',
  testID,
}: TextFieldProps) {
  const theme = useTheme();
  const { colors, spacing, shape, metrics } = theme;
  const ios = theme.platform === 'ios';
  const [focused, setFocused] = useState(false);
  const search = variant === 'search';
  const clearable = clearableProp || search;

  const input = (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder ?? (search ? label : undefined)}
      placeholderTextColor={colors.tertiaryLabel}
      secureTextEntry={secureTextEntry}
      multiline={multiline}
      autoCapitalize={autoCapitalize}
      autoCorrect={false}
      keyboardType={keyboardType}
      returnKeyType={returnKeyType ?? (search ? 'search' : undefined)}
      onSubmitEditing={onSubmitEditing}
      submitBehavior={keepFocusOnSubmit ? 'submit' : undefined}
      autoFocus={autoFocus}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => {
        setFocused(false);
        onBlur?.();
      }}
      selectionColor={colors.accent}
      cursorColor={colors.accent}
      testID={testID}
      style={[
        theme.type.body,
        {
          flex: clearable ? 1 : undefined,
          color: colors.label,
          fontFamily: theme.fontFamily.system,
          paddingVertical: ios || search ? spacing.sm + 2 : spacing.xs,
          minHeight: multiline ? 120 : undefined,
          textAlignVertical: multiline ? 'top' : 'center',
          outlineWidth: 0,
          // A 'solid' style makes the zero width win over the browser's focus ring in the web preview.
          outlineStyle: 'solid',
        },
      ]}
    />
  );

  const field = clearable ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      {input}
      {value ? (
        <Pressable
          testID={testID ? `${testID}-clear` : undefined}
          accessibilityRole="button"
          accessibilityLabel={`Clear ${label}`}
          hitSlop={14}
          onPress={() => onChangeText('')}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <Icon name="close" size={16} color={colors.secondaryLabel} />
        </Pressable>
      ) : null}
    </View>
  ) : (
    input
  );

  const indicator = error ? colors.danger : focused ? colors.accent : colors.secondaryLabel;

  if (search) {
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: metrics.hitTarget,
          paddingHorizontal: spacing.lg,
          borderRadius: shape.pill,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: focused ? colors.accent : colors.control,
        }}
      >
        <Icon name="search" size={17} color={colors.tertiaryLabel} />
        <View style={{ flex: 1 }}>{field}</View>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.xs + 2 }}>
      {ios ? (
        <>
          <Text variant="footnote" weight="500" tone="secondary">
            {label}
          </Text>
          <View
            style={{
              // The edge already marks the field; a grey fill on top of it looked disabled.
              backgroundColor: colors.surface,
              borderRadius: shape.md,
              paddingHorizontal: spacing.md,
              minHeight: metrics.hitTarget,
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: error ? colors.danger : focused ? colors.accent : colors.control,
            }}
          >
            {field}
          </View>
        </>
      ) : (
        <View
          style={{
            backgroundColor: colors.fill,
            borderTopLeftRadius: 4,
            borderTopRightRadius: 4,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            minHeight: 56,
            borderBottomWidth: focused || error ? 2 : 1,
            borderBottomColor: indicator,
          }}
        >
          <Text
            variant="footnote"
            color={error ? colors.danger : focused ? colors.accent : colors.secondaryLabel}
          >
            {label}
          </Text>
          {field}
        </View>
      )}
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="footnote" tone="secondary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}
