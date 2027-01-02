/**
 * Ids for entries whose format has none (log lines, CSV rows, prompts). The id is derived from
 * the entry's text, so it still names the same entry after someone inserted another one above it,
 * and it stops matching, instead of hitting a neighbour, once the entry itself was changed.
 */
const hash = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `r${h.toString(36)}`;
};

/** One id per row, in order; identical rows get `-2`, `-3`, … */
export function rowIds(rows: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const id = hash(row);
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return n === 1 ? id : `${id}-${n}`;
  });
}
