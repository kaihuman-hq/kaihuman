import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStackScreenOptions, useTabRootOptions } from './stack-options.js';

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
});
