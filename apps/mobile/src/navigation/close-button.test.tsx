import { describe, expect, it } from 'vitest';
import { CloseButton, closeButtonHeaderRight } from './close-button.js';

describe('closeButtonHeaderRight', () => {
  // React Navigation calls `headerRight` as a function inside the header's render. Calling it must
  // not run hooks, or a screen that overrides it with a hook-free option changes the hook count
  // (React error #300 on every quick-capture route).
  it('returns the button element without running hooks', () => {
    const el = closeButtonHeaderRight();
    expect(el.type).toBe(CloseButton);
  });
});
