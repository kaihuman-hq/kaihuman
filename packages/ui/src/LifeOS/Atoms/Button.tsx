import type { ComponentChildren, h } from 'preact';
import { cn } from '../../utils';

type ButtonProps = h.JSX.HTMLAttributes<HTMLButtonElement> & {
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  type?: 'button' | 'submit';
  disabled?: boolean;
};

const KIND = {
  primary: 'bg-[var(--k-lime)] text-[var(--k-ink)] font-semibold',
  secondary: 'bg-[var(--k-card)] text-[var(--k-fg)] border border-[var(--k-line2)]',
  ghost: 'bg-transparent text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]',
  danger: 'bg-[var(--k-card)] text-[var(--k-bad)] border border-[var(--k-line2)]',
} as const;

const SIZE = { md: 'h-10 px-[18px]', sm: 'h-8 px-3' } as const;

export const Button = ({
  kind = 'secondary',
  size = 'md',
  disabled,
  class: cls,
  className,
  children,
  ...rest
}: ButtonProps & { class?: string; className?: string }) => (
  <button
    type="button"
    {...rest}
    disabled={disabled}
    data-kind={kind}
    data-size={size}
    class={cn(
      'inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-k-ui whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-acc)] disabled:opacity-40 disabled:pointer-events-none',
      KIND[kind],
      SIZE[size],
      cls,
      className,
    )}
  >
    {children}
  </button>
);

type IconButtonProps = h.JSX.HTMLAttributes<HTMLButtonElement> & {
  label: string;
  size?: 40 | 32 | 28;
  kind?: 'ghost' | 'glass';
  disabled?: boolean;
  children?: ComponentChildren;
};

const ICON_SIZE = { 40: 'size-10', 32: 'size-8', 28: 'size-7' } as const;

export const IconButton = ({
  label,
  size = 40,
  kind = 'ghost',
  class: cls,
  className,
  children,
  ...rest
}: IconButtonProps & { class?: string; className?: string }) => (
  <button
    type="button"
    {...rest}
    aria-label={label}
    title={label}
    data-kind={kind}
    data-size={size}
    class={cn(
      'inline-flex shrink-0 items-center justify-center rounded-full text-[var(--k-fg2)] transition-colors hover:bg-[var(--k-paper2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-acc)] disabled:opacity-40 disabled:pointer-events-none',
      kind === 'glass' &&
        'bg-[var(--k-dock)] border border-[var(--k-edge)] shadow-[var(--k-lift-2)]',
      ICON_SIZE[size],
      cls,
      className,
    )}
  >
    {children}
  </button>
);
