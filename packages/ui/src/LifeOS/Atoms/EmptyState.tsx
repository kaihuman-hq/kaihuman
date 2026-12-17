import type { ComponentChildren } from 'preact';

export const EmptyState = ({
  icon,
  title,
  text,
  action,
}: {
  icon: ComponentChildren;
  title: string;
  text?: string;
  action?: ComponentChildren;
}) => (
  <div class="flex flex-col items-center gap-3 px-4 py-8 text-center">
    <div
      aria-hidden="true"
      class="flex size-[72px] items-center justify-center rounded-full bg-[var(--k-pane)] text-[var(--k-mut)] [&>svg]:size-8"
    >
      {icon}
    </div>
    <h3 class="text-k-title text-[var(--k-fg)]">{title}</h3>
    {text && <p class="text-k-body text-[var(--k-mut)]">{text}</p>}
    {action}
  </div>
);
