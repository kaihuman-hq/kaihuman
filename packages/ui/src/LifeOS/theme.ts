import { signal } from '@preact/signals';

export type ThemeChoice = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const KEY = 'lifeos-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Stored names `nexus` and `amethyst` are legacy spellings of Dark. */
export function choiceOf(stored: string | null | undefined): ThemeChoice {
  if (stored === 'light') return 'light';
  if (stored === 'nexus' || stored === 'amethyst' || stored === 'dark') return 'dark';
  return 'system';
}

/** System is stored as an absent key, so choosing it leaves nothing to migrate. */
export function storedOf(choice: ThemeChoice): 'light' | 'nexus' | undefined {
  if (choice === 'light') return 'light';
  if (choice === 'dark') return 'nexus';
  return undefined;
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  if (choice === 'system') return systemDark ? 'dark' : 'light';
  return choice;
}

const media = (): MediaQueryList | undefined =>
  typeof window !== 'undefined' ? window.matchMedia?.(DARK_QUERY) : undefined;

const readStored = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export const resolvedTheme = signal<ResolvedTheme>(
  resolveTheme(choiceOf(readStored()), media()?.matches ?? false),
);

let unlisten: (() => void) | undefined;

export function applyTheme(stored: string | null | undefined): void {
  const choice = choiceOf(stored);
  unlisten?.();
  unlisten = undefined;

  const mq = media();
  const apply = () => {
    const next = resolveTheme(choice, mq?.matches ?? false);
    resolvedTheme.value = next;
    if (typeof document !== 'undefined') document.documentElement.setAttribute('data-theme', next);
  };
  apply();

  if (choice === 'system' && mq) {
    mq.addEventListener('change', apply);
    unlisten = () => mq.removeEventListener('change', apply);
  }

  // Cache the stored value as is, so a legacy name is not rewritten until the user picks.
  try {
    if (stored) localStorage.setItem(KEY, stored);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: the theme still applies for this session.
  }
}
