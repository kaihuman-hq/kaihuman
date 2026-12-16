import type { ComponentChildren } from 'preact';

export const Kbd = ({ children }: { children: ComponentChildren }) => (
  <kbd class="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-[var(--k-line2)] bg-[var(--k-card)] px-1.5 text-k-kbd text-[var(--k-fg2)]">
    {children}
  </kbd>
);
