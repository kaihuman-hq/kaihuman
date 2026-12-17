import type { ComponentChildren, h } from 'preact';
import { cn } from '../../utils';

interface MonoProps extends h.JSX.HTMLAttributes<any> {
  children: ComponentChildren;
  className?: string;
}

// Names are historical ("Mono"); they now render Inter on the brand type scale.
export const MonoHeader = ({ children, className, ...props }: MonoProps) => (
  <h2 className={cn('text-k-headline text-[var(--k-fg)]', className)} {...props}>
    {children}
  </h2>
);

export const MonoText = ({ children, className, ...props }: MonoProps) => (
  <p className={cn('text-k-body text-[var(--k-fg2)]', className)} {...props}>
    {children}
  </p>
);

export const MonoLabel = ({ children, className, ...props }: MonoProps) => (
  <span className={cn('text-k-meta text-[var(--k-mut)]', className)} {...props}>
    {children}
  </span>
);
