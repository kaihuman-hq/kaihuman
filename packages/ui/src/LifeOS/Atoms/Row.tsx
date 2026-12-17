import type { ComponentChildren } from 'preact';

export const Row = ({
  title,
  body,
  meta,
  right,
  onClick,
  href,
}: {
  title: ComponentChildren;
  body?: ComponentChildren;
  meta?: ComponentChildren;
  right?: ComponentChildren;
  onClick?: () => void;
  href?: string;
}) => {
  const inner = (
    <>
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="truncate text-k-row text-[var(--k-fg)]">{title}</span>
        {body && <span class="truncate text-k-body text-[var(--k-fg2)]">{body}</span>}
        {meta && <span class="truncate text-k-meta text-[var(--k-mut)]">{meta}</span>}
      </span>
      {right && (
        <span class="flex shrink-0 items-center gap-2 text-k-time tabular-nums text-[var(--k-mut)]">
          {right}
        </span>
      )}
    </>
  );
  const cls = 'flex w-full items-center gap-3 rounded-[14px] px-4 py-3 text-left';
  if (href) {
    return (
      <a href={href} class={`${cls} hover:bg-[var(--k-paper2)]`}>
        {inner}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} class={`${cls} hover:bg-[var(--k-paper2)]`}>
        {inner}
      </button>
    );
  }
  return <div class={cls}>{inner}</div>;
};
