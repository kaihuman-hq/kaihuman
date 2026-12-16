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
        style={{ background: `hsl(${hue} var(--k-dot-s) var(--k-dot-l))` }}
      />
    )}
    <span class="truncate">{children}</span>
  </span>
);

/** Stable 0-359 hue for a label such as a tag, so one tag keeps one dot colour. */
export const hueOf = (label: string): number => {
  let h = 0;
  for (const ch of label) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
};
