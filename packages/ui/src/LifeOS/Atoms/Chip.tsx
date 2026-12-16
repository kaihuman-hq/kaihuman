import type { ComponentChildren } from 'preact';
import { cn } from '../../utils';

const KIND = {
  neutral: 'bg-[var(--k-pane)] text-[var(--k-fg2)]',
  selected: 'bg-[var(--k-acc-sub)] text-[var(--k-acc-text)]',
  warn: 'bg-[var(--k-warn-bg)] text-[var(--k-fg)]',
  label: 'bg-transparent text-[var(--k-fg2)] shadow-[inset_0_0_0_1px_var(--k-line2)]',
} as const;

export const Chip = ({
  kind = 'neutral',
  hue,
  children,
}: {
  kind?: keyof typeof KIND;
  hue?: number;
  children: ComponentChildren;
}) => (
  <span
    data-kind={kind}
    class={cn(
      'inline-flex h-[22px] max-w-full items-center gap-1.5 rounded-full px-2 text-k-chip whitespace-nowrap',
      KIND[kind],
    )}
  >
    {kind === 'label' && hue !== undefined && (
      <span
        data-dot
        aria-hidden="true"
        class="size-2 shrink-0 rounded-full"
        style={{ background: `hsl(${hue} 55% 52%)` }}
      />
    )}
    <span class="truncate">{children}</span>
  </span>
);
