import type { ComponentChildren } from 'preact';

export const PageHeader = ({
  title,
  eyebrow,
  actions,
}: {
  title: string;
  eyebrow?: string;
  actions?: ComponentChildren;
}) => (
  <header class="mb-6 flex items-end justify-between gap-4">
    <div class="min-w-0">
      {eyebrow && <p class="truncate text-k-meta text-[var(--k-mut)]">{eyebrow}</p>}
      <h1 data-truncate class="truncate text-k-display text-[var(--k-fg)]">
        {title}
      </h1>
    </div>
    {actions && <div class="flex shrink-0 items-center gap-2">{actions}</div>}
  </header>
);

export const SectionHead = ({ title, meta }: { title: string; meta?: ComponentChildren }) => (
  <div class="mb-3 flex items-baseline justify-between gap-3">
    <h2 data-truncate class="min-w-0 truncate text-k-headline text-[var(--k-fg)]">
      {title}
    </h2>
    {meta && <span class="shrink-0 text-k-meta text-[var(--k-mut)]">{meta}</span>}
  </div>
);
