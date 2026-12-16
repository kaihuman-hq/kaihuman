import { motion } from '../theme/tokens.js';

/**
 * Motion constants for the ＋ quick menu. `progress` runs 0 (closed) to 1 (open) and is shared with
 * the tab bar so its ＋ hands over to the menu's own, which turns into the ×.
 */

/** Brand enter spring (26/180): the card scales out of its bottom-right corner, over the ＋. */
export const OPEN_SPRING = {
  damping: motion.enter.damping,
  stiffness: motion.enter.stiffness,
  mass: 1,
} as const;

/** Closing is a quick fade, not a spring: the card is gone before the finger moves on. */
export const CLOSE_MS = motion.sheetCloseMs;

/** The ＋ turns 45° to read as an ×. */
export const PLUS_TURN_DEG = 45;

/** Card scale at progress 0; it grows to 1 from its bottom-right corner. */
export const CARD_FROM_SCALE = 0.82;

/** Gap between the card's bottom edge and the search pill. */
export const CARD_GAP = 8;

/** Distance from the card's bottom-right corner to the ＋ centre, so the card appears to leave it. */
export const ORIGIN_SHIFT = { x: 22, y: 36 } as const;

/** Card transform for a progress value: scale and slide from the ＋ toward its resting place. */
export function cardPose(progress: number): {
  scale: number;
  x: number;
  y: number;
  opacity: number;
} {
  'worklet';
  const p = progress < 0 ? 0 : progress > 1 ? 1 : progress;
  const away = 1 - progress;
  return {
    scale: CARD_FROM_SCALE + (1 - CARD_FROM_SCALE) * progress,
    x: -away * ORIGIN_SHIFT.x,
    y: away * ORIGIN_SHIFT.y,
    opacity: p,
  };
}
