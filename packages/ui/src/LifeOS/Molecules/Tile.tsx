import type { ComponentChildren } from 'preact';
import { cn } from '../../utils';
import { Card, CardHeader } from '../Atoms/Card';

export interface TileProps {
  title?: string;
  children: ComponentChildren;
  column?: 'left' | 'center' | 'right';
  isCollapsed?: boolean;
  className?: string;
  onClick?: () => void;
  type?: 'FILE' | 'FOLDER';
}

export const Tile = ({
  title,
  children,
  column: _column = 'center',
  isCollapsed = false,
  className,
  onClick,
}: TileProps) => {
  const body = (
    <div
      class={cn(
        'relative flex-1 overflow-auto transition-opacity duration-300',
        isCollapsed ? 'pointer-events-none opacity-0' : 'opacity-100',
      )}
    >
      {children}
    </div>
  );
  // Without a title the tile is only a stage for its content: no card chrome (flat shell).
  if (!title) {
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: tile click handler
      // biome-ignore lint/a11y/useKeyWithClickEvents: tile click handler
      <div onClick={onClick} class={cn('relative flex h-full flex-col overflow-hidden', className)}>
        {body}
      </div>
    );
  }
  return (
    <Card onClick={onClick} class={cn('relative h-full', className)}>
      {!isCollapsed && <CardHeader title={title} />}
      {body}
    </Card>
  );
};
