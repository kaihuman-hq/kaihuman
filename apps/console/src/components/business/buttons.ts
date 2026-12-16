/**
 * Button classes shared by the business pages. Links that act as buttons (navigation) use the
 * same classes as real buttons so a primary action looks the same either way. They mirror the
 * `Button` atom; the primary keeps the accent hook that the Life OS stylesheet turns into the
 * one lime call to action.
 */
const BASE =
  'inline-flex shrink-0 items-center justify-center rounded-full text-k-ui whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-acc)] disabled:opacity-40 disabled:pointer-events-none';
const PRIMARY_LOOK = 'bg-[var(--los-accent)] text-black font-semibold hover:opacity-90';
const SECONDARY_LOOK =
  'bg-[var(--k-card)] text-[var(--k-fg)] border border-[var(--k-line2)] hover:bg-[var(--k-paper2)]';

/** The one main action of a form or section. */
export const PRIMARY = `${BASE} h-10 px-[18px] ${PRIMARY_LOOK}`;
/** A secondary action next to `PRIMARY`. */
export const SECONDARY = `${BASE} h-10 px-[18px] ${SECONDARY_LOOK}`;
/** Compact primary, for inline controls. */
export const PRIMARY_MD = `${BASE} h-8 px-3 ${PRIMARY_LOOK}`;
/** Compact secondary. */
export const SECONDARY_MD = `${BASE} h-8 px-3 ${SECONDARY_LOOK}`;
/** Row-level actions in tables and lists. */
export const BUTTON_SM = `${BASE} h-8 px-3 ${SECONDARY_LOOK}`;
