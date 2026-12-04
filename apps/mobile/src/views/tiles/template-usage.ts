import { getCoreStorage } from '@kaihuman/core';
import { signal } from '@preact/signals';

/** Copy/share count per template entry, keyed by `usageKey`. Device-local, never synced. */
export type UsageCounts = Readonly<Record<string, number>>;

const USAGE_KEY = 'kh.mobile.template-usage';

/** File path plus entry title: titles are unique within a file, not across files. */
export const usageKey = (path: string | undefined, title: string): string =>
  `${path ?? ''}#${title}`;

/** Tolerates missing or corrupt storage: only positive integer counts survive. */
export function parseUsage(raw: string | null): UsageCounts {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isInteger(v) && v > 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export const bumpUsage = (counts: UsageCounts, key: string): UsageCounts => ({
  ...counts,
  [key]: (counts[key] ?? 0) + 1,
});

/** Most used first; `Array.prototype.sort` is stable, so ties keep the file's order. */
export function sortByUsage<T>(
  rows: readonly T[],
  counts: UsageCounts,
  keyOf: (row: T) => string,
): T[] {
  return [...rows].sort((a, b) => (counts[keyOf(b)] ?? 0) - (counts[keyOf(a)] ?? 0));
}

const load = (): UsageCounts => {
  try {
    return parseUsage(getCoreStorage().getItem(USAGE_KEY));
  } catch {
    return {};
  }
};

export const templateUsage = signal<UsageCounts>(load());

export function recordTemplateUse(key: string): void {
  templateUsage.value = bumpUsage(templateUsage.value, key);
  try {
    getCoreStorage().setItem(USAGE_KEY, JSON.stringify(templateUsage.value));
  } catch {
    // Ordering is a convenience; a failed write must not break the copy itself.
  }
}
