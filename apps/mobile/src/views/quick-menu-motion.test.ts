import { describe, expect, it } from 'vitest';
import { CARD_FROM_SCALE, cardPose, ORIGIN_SHIFT } from './quick-menu-motion.js';

describe('cardPose', () => {
  it('starts small, transparent and at the ＋', () => {
    expect(cardPose(0)).toEqual({
      scale: CARD_FROM_SCALE,
      x: -ORIGIN_SHIFT.x,
      y: ORIGIN_SHIFT.y,
      opacity: 0,
    });
  });

  it('rests at full size in place', () => {
    expect(cardPose(1)).toEqual({ scale: 1, x: -0, y: 0, opacity: 1 });
  });

  it('keeps opacity in range through spring overshoot', () => {
    expect(cardPose(1.05).opacity).toBe(1);
    expect(cardPose(-0.1).opacity).toBe(0);
  });
});
