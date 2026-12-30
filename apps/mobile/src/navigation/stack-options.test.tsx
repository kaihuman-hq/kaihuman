import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStackScreenOptions, useTabRootOptions } from './stack-options.js';

const scheme = vi.hoisted(() => ({ current: 'dark' as 'light' | 'dark' }));

// react-native-web reads the media query once at load, so drive the hook directly.
vi.mock('react-native', async () => ({
  ...(await vi.importActual<object>('react-native-web')),
  useColorScheme: () => scheme.current,
}));

describe('stack options', () => {
  // The native stack hard-codes `freezeOnBlur: false` and only lets `unstable_nativeProps` override it.
  it('freezes blurred stack screens', () => {
    const { result } = renderHook(() => useStackScreenOptions());
    expect(result.current.unstable_nativeProps?.freezeOnBlur).toBe(true);
  });

  it('keeps freezing on tab root screens', () => {
    const { result } = renderHook(() => useTabRootOptions());
    expect(result.current.unstable_nativeProps?.freezeOnBlur).toBe(true);
  });

  // Otherwise the bar follows the navigation theme (always light), and iOS 26 puts light glass
  // behind the Save button in dark mode.
  it.each(['light', 'dark'] as const)('draws the native bar in the %s app scheme', (current) => {
    scheme.current = current;
    const { result } = renderHook(() => useStackScreenOptions());
    expect(result.current.headerUserInterfaceStyle).toBe(current);
  });
});
