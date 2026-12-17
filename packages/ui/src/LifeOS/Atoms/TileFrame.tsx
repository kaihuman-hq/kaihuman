import type { ComponentChildren } from 'preact';
import { cn } from '../../utils';

export interface TileFrameProps {
  children: ComponentChildren;
  className?: string;
  variant?: 'default' | 'active' | 'zen';
  onClick?: () => void;
}

export const TileFrame = ({
  children,
  className,
  variant = 'default',
  onClick,
}: TileFrameProps) => {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: tile frame click handler
    // biome-ignore lint/a11y/useKeyWithClickEvents: tile frame click handler
    <div
      className={cn(
        'life-os-root relative border border-transparent transition-all duration-300 overflow-hidden',
        'border-[var(--los-border)] bg-[var(--los-bg)]',
        variant === 'active' && 'border-[var(--k-acc)]',
        variant === 'zen' && 'border-none',
        className,
      )}
      onClick={onClick}
    >
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
};
