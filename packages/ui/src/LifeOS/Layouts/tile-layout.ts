export type TileSpan = { cols: 1 | 2; rows: 1 | 2 | 3 };

const S: TileSpan = { cols: 1, rows: 1 };
const M: TileSpan = { cols: 1, rows: 2 };
const L: TileSpan = { cols: 2, rows: 2 };
const XL: TileSpan = { cols: 2, rows: 3 };
const grow = (span: TileSpan): TileSpan =>
  span.rows === 1 ? M : span.rows === 2 ? (span.cols === 1 ? L : XL) : XL;

// Kinds are the middle suffix of `name.<kind>.<ext>`.
const SMALL = new Set(['board-overview', 'countdown', 'stat']);
const LARGE = new Set(['timetracking', 'data-collection', 'sheet', 'budget', 'stocks']);

const sentence = (kind: string) => {
  const text = kind.replace(/-/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export function tileTitle(path: string): { title: string; subtitle: string; kind: string } {
  const slash = path.lastIndexOf('/');
  const dir = slash === -1 ? '' : path.slice(0, slash);
  const file = (slash === -1 ? path : path.slice(slash + 1)).replace(/\.enc$/i, '');
  // Leading dots belong to the name (`.hidden`), so the split starts after them.
  const lead = /^\.*/.exec(file)?.[0] ?? '';
  const segs = file.slice(lead.length).split('.');
  const last = segs.length - 1;
  const kind = last >= 2 ? (segs[last - 1] ?? '').toLowerCase() : '';
  const name = last >= 2 ? segs.slice(0, last - 1).join('.') : (segs[0] ?? '');
  const title = lead + name || file || dir.split('/').pop() || path || 'Untitled';
  const subtitle = [kind && sentence(kind), dir].filter(Boolean).join(' · ');
  return { title, subtitle, kind };
}

export function tileSpan(kind: string, expanded: boolean): TileSpan {
  const base = SMALL.has(kind) ? S : LARGE.has(kind) ? L : M;
  return expanded ? grow(base) : base;
}
