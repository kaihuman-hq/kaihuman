import { render, screen } from '@testing-library/react';
import { Platform, Text } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';
import {
  KEYBOARD_BEHAVIOR,
  KeyboardLift,
  keyboardDockPadding,
  keyboardScrollProps,
  liftOffset,
} from './keyboard.js';

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
});

describe('keyboard handling', () => {
  it('lifts with padding on every platform (Android is edge-to-edge)', () => {
    expect(KEYBOARD_BEHAVIOR).toBe('padding');
  });

  it('lets an iOS scroll view inset itself only when nothing lifts it', () => {
    Platform.OS = 'ios';
    expect(keyboardScrollProps(false).automaticallyAdjustKeyboardInsets).toBe(true);
    expect(keyboardScrollProps(true).automaticallyAdjustKeyboardInsets).toBe(false);
    Platform.OS = 'android';
    expect(keyboardScrollProps(false).automaticallyAdjustKeyboardInsets).toBe(false);
    expect(keyboardScrollProps(false).keyboardShouldPersistTaps).toBe('handled');
  });

  it('offsets by the header, except in a modal sheet the header context still reaches', () => {
    expect(liftOffset(96, false)).toBe(96);
    expect(liftOffset(undefined, false)).toBe(0);
    expect(liftOffset(96, true)).toBe(0);
  });

  it('rests a docked field the gap above the keyboard, counting what it covers below', () => {
    // Container ends at 760 (above an 84pt tab bar); keyboard top at 508 → 252 + gap.
    expect(keyboardDockPadding(760, 508, 8)).toBe(260);
    // A keyboard that does not reach the container leaves only the gap.
    expect(keyboardDockPadding(400, 508, 8)).toBe(8);
  });

  it('renders its children', () => {
    render(
      <KeyboardLift>
        <Text>field</Text>
      </KeyboardLift>,
    );
    expect(screen.getByText('field')).toBeTruthy();
  });
});
