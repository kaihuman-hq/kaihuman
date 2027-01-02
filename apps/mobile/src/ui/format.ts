/** Figures and dates as people read them: `22,591.00`, `16 Nov`, `16 – 21 Nov 2026`. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;

/** Thousands grouped, a fixed number of decimals. */
export const figure = (n: number, digits = 2): string =>
  n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Thousands grouped, up to two decimals and only when there are any. */
export const plainFigure = (n: number): string =>
  n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** `figure` with a plus in front of a gain; a loss brings its own minus. */
export const signedFigure = (n: number, digits = 2): string =>
  `${n > 0 ? '+' : ''}${figure(n, digits)}`;

/** `2026-11-16` -> `16 Nov`, with the year when it is not `now`'s. Other text passes through. */
export const dayText = (iso: string, now: Date): string => {
  const m = ISO_DAY.exec(iso);
  const month = MONTHS[Number(m?.[2]) - 1];
  if (!m || !month) return iso;
  const year = Number(m[1]) === now.getFullYear() ? '' : ` ${m[1]}`;
  return `${Number(m[3])} ${month}${year}`;
};

/** `16 – 21 Nov`, `28 Nov – 3 Dec`, `28 Dec 2026 – 3 Jan 2027`; one day when both are the same. */
export const dayRangeText = (start: string, end: string, now: Date): string => {
  const a = ISO_DAY.exec(start);
  const b = ISO_DAY.exec(end);
  if (!a || !b) return [start, end].filter(Boolean).join(' – ');
  if (a[0] === b[0]) return dayText(start, now);
  const last = dayText(end, now);
  if (a[1] !== b[1]) return `${dayText(start, new Date(0))} – ${dayText(end, new Date(0))}`;
  if (a[2] === b[2]) return `${Number(a[3])} – ${last}`;
  return `${Number(a[3])} ${MONTHS[Number(a[2]) - 1]} – ${last}`;
};

/** A moment on this device's clock: `16 Nov, 09:05`. */
export const dateTimeText = (iso: string | number, now: Date): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  return `${dayText(day, now)}, ${two(d.getHours())}:${two(d.getMinutes())}`;
};
