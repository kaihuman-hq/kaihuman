import { authStore, exitDemoMode, isDemoMode } from '@kaihuman/core';
import { useEffect } from 'preact/hooks';
import { route } from 'preact-router';

/**
 * Says the demo is a demo, and is the way out of it: nothing in the demo is saved, so whoever
 * came from a link needs to know that, and how to start with their own repository.
 *
 * Floats over the page rather than taking a row, since every page sizes itself to the viewport.
 */
export function DemoBanner() {
  const shown = isDemoMode.value;
  // Pages read this to keep their last row clear of the floating banner.
  useEffect(() => {
    if (!shown) return;
    document.documentElement.style.setProperty('--kh-banner-h', '56px');
    return () => document.documentElement.style.removeProperty('--kh-banner-h');
  }, [shown]);
  if (!shown) return null;
  return (
    <aside
      aria-label="Demo mode"
      class="fixed inset-x-0 mx-auto w-fit bottom-20 sm:bottom-6 md:left-[248px] z-[100] flex whitespace-nowrap items-center gap-3 rounded-full bg-[var(--los-glass-bg)] backdrop-blur-md px-4 py-2 text-xs shadow-[var(--k-lift-2)] max-w-[calc(100vw-2rem)]"
    >
      <span class="text-[var(--los-muted)] sm:hidden">Demo · not saved</span>
      <span class="text-[var(--los-muted)] hidden sm:inline">
        Demo — nothing you change is saved
      </span>
      <button
        type="button"
        class="shrink-0 font-bold text-[var(--los-accent)] hover:underline"
        onClick={() => {
          exitDemoMode();
          authStore.login();
        }}
      >
        Sign in with GitHub
      </button>
      <button
        type="button"
        class="shrink-0 text-[var(--los-muted)] hover:text-[var(--los-fg)]"
        onClick={() => {
          exitDemoMode();
          route('/login', true);
        }}
      >
        Exit
      </button>
    </aside>
  );
}
