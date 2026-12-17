import type { ComponentChildren, JSX } from 'preact';
import { cn } from '../../utils';

type CardProps = JSX.HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'li';
  class?: string;
  children: ComponentChildren;
};

// L2 surface: card + 1px edge + card shadow; hover only moves the edge (no shadow jump).
export const Card = ({ as = 'div', class: cls, children, ...rest }: CardProps) => {
  const Tag = as as 'div';
  return (
    <Tag
      {...(rest as JSX.HTMLAttributes<HTMLDivElement>)}
      class={cn(
        'flex flex-col overflow-hidden rounded-[20px] border border-[var(--k-edge)] bg-[var(--k-card)] p-5 shadow-[var(--k-shadow-card)] transition-colors hover:border-[var(--k-line2)]',
        cls,
      )}
    >
      {children}
    </Tag>
  );
};

export const CardHeader = ({
  title,
  subtitle,
  tooltip,
  actions,
}: {
  title: string;
  subtitle?: string;
  tooltip?: string;
  actions?: ComponentChildren;
}) => (
  <div class="group/card-header flex h-11 shrink-0 items-start gap-2" title={tooltip}>
    <div class="min-w-0 flex-1">
      <h2 data-truncate title={tooltip} class="truncate text-k-headline text-[var(--k-fg)]">
        {title}
      </h2>
      {subtitle && <p class="truncate text-k-meta text-[var(--k-mut)]">{subtitle}</p>}
    </div>
    {actions && (
      <div class="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover/card-header:opacity-100 group-focus-within/card-header:opacity-100 [@media(hover:none)]:opacity-100">
        {actions}
      </div>
    )}
  </div>
);
