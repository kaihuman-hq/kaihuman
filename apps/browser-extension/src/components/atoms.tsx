import type { ComponentChildren, JSX } from 'preact';

// Local atoms for the extension (round-2 4.6 / 4.7). Colours come from --k-* tokens, type from text-nt-*.
// Every atom carries data-kind so tests and shots can find it without class names.

const join = (...c: (string | undefined | false)[]) => c.filter(Boolean).join(' ');

export function Card(p: {
  as?: 'div' | 'section' | 'li';
  class?: string;
  children: ComponentChildren;
}) {
  const Tag = p.as ?? 'div';
  return (
    <Tag
      data-kind="card"
      class={join(
        'rounded-[20px] border border-[var(--k-edge)] bg-[var(--k-card)] p-4 shadow-[var(--k-shadow-card)] min-w-0',
        p.class,
      )}
    >
      {p.children}
    </Tag>
  );
}

export function SectionHead(p: { title: string; meta?: ComponentChildren }) {
  return (
    <div data-kind="section-head" class="mb-3 flex min-w-0 items-baseline justify-between gap-3">
      <h2 class="m-0 truncate text-nt-headline text-[var(--k-fg)]">{p.title}</h2>
      {p.meta != null && (
        <span class="shrink-0 text-nt-meta tabular-nums text-[var(--k-mut)]">{p.meta}</span>
      )}
    </div>
  );
}

export function Row(p: {
  title: ComponentChildren;
  body?: ComponentChildren;
  meta?: ComponentChildren;
  right?: ComponentChildren;
  onClick?: () => void;
  href?: string;
  /** Tooltip for detail the row does not show (a URL, a date, a path). */
  hint?: string;
  /** Set when the row toggles a region below it. */
  expanded?: boolean;
}) {
  const cls =
    'flex w-full min-w-0 items-center gap-3 rounded-[14px] px-4 py-3 text-left text-inherit no-underline border-0 bg-transparent hover:bg-[var(--k-paper2)] focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]';
  const title = typeof p.title === 'string' ? p.title : undefined;
  const inner = (
    <>
      <span class="flex min-w-0 flex-1 flex-col">
        <span data-truncate title={title} class="truncate text-nt-row text-[var(--k-fg)]">
          {p.title}
        </span>
        {p.body != null && <span class="truncate text-nt-body text-[var(--k-fg2)]">{p.body}</span>}
        {p.meta != null && <span class="truncate text-nt-meta text-[var(--k-mut)]">{p.meta}</span>}
      </span>
      {p.right != null && (
        <span class="flex shrink-0 items-center gap-2 text-nt-time tabular-nums text-[var(--k-mut)]">
          {p.right}
        </span>
      )}
    </>
  );
  if (p.href) {
    return (
      <a data-kind="row" class={cls} href={p.href} title={p.hint}>
        {inner}
      </a>
    );
  }
  if (p.onClick) {
    return (
      <button
        data-kind="row"
        type="button"
        class={cls}
        title={p.hint}
        onClick={p.onClick}
        aria-expanded={p.expanded}
      >
        {inner}
      </button>
    );
  }
  return (
    <div data-kind="row" class={cls} title={p.hint}>
      {inner}
    </div>
  );
}

const CHIP_KIND = {
  neutral: 'bg-[var(--k-pane)] text-[var(--k-fg2)]',
  selected: 'bg-[var(--k-acc-sub)] text-[var(--k-acc-text)]',
  warn: 'bg-[var(--k-warn-bg)] text-[var(--k-warn)]',
  label: 'bg-transparent text-[var(--k-fg2)] shadow-[inset_0_0_0_1px_var(--k-line2)]',
} as const;

export function Chip(p: {
  kind?: 'neutral' | 'selected' | 'warn' | 'label';
  hue?: number;
  children: ComponentChildren;
}) {
  const kind = p.kind ?? 'neutral';
  return (
    <span
      data-kind={`chip-${kind}`}
      class={join(
        'inline-flex h-[22px] max-w-full items-center gap-1.5 rounded-full px-2 text-nt-chip whitespace-nowrap',
        CHIP_KIND[kind],
      )}
    >
      {kind === 'label' && (
        <span
          data-dot
          aria-hidden="true"
          class="size-1.5 shrink-0 rounded-full"
          style={{ background: `hsl(${p.hue ?? 0} var(--k-hue-s) var(--k-hue-l))` }}
        />
      )}
      <span class="truncate">{p.children}</span>
    </span>
  );
}

const BTN_KIND = {
  primary: 'bg-[var(--k-lime)] text-[var(--k-ink)] border-transparent font-semibold',
  secondary: 'bg-[var(--k-card)] text-[var(--k-fg)] border-[var(--k-line2)]',
  ghost: 'bg-transparent text-[var(--k-fg2)] border-transparent hover:bg-[var(--k-paper2)]',
  danger: 'bg-[var(--k-card)] text-[var(--k-bad)] border-[var(--k-line2)]',
} as const;

type ButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
};

/** Class string of a Button, for the few places that need the look on a non-button or a submit. */
export const buttonClass = (kind: keyof typeof BTN_KIND = 'secondary', size: 'md' | 'sm' = 'md') =>
  join(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border text-nt-ui whitespace-nowrap disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]',
    size === 'md' ? 'h-10 px-[18px]' : 'h-8 px-3',
    BTN_KIND[kind],
  );

export function Button({
  kind = 'secondary',
  size = 'md',
  class: cls,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      data-kind={kind}
      data-size={size}
      class={join(buttonClass(kind, size), typeof cls === 'string' ? cls : undefined)}
    >
      {children}
    </button>
  );
}

type IconButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  size?: 32 | 28;
};

export function IconButton({ label, size = 32, class: cls, children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={label}
      title={label}
      data-kind="icon-button"
      data-size={size}
      class={join(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--k-fg2)] hover:bg-[var(--k-paper2)] disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]',
        size === 32 ? 'size-8' : 'size-7',
        typeof cls === 'string' ? cls : undefined,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>(p: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      data-kind="segmented"
      role="radiogroup"
      aria-label={p.label}
      class="inline-flex h-9 items-center gap-0.5 rounded-full bg-[var(--k-pane)] p-0.5"
    >
      {p.options.map((o) => {
        const on = o.value === p.value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a pill group with aria-checked is the design; native radios cannot be styled this way
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            data-active={on ? '' : undefined}
            onClick={() => p.onChange(o.value)}
            class={join(
              'h-8 cursor-pointer rounded-full border-0 px-3 text-nt-ui focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]',
              on ? 'bg-[var(--k-fg)] text-[var(--k-bg)]' : 'bg-transparent text-[var(--k-fg2)]',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Kbd(p: { children: ComponentChildren }) {
  return (
    <kbd
      data-kind="kbd"
      class="inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-[var(--k-line2)] bg-[var(--k-pane)] px-1 font-[inherit] text-nt-kbd text-[var(--k-fg2)]"
    >
      {p.children}
    </kbd>
  );
}

export function EmptyLine(p: { icon?: ComponentChildren; children: ComponentChildren }) {
  return (
    <p data-kind="empty" class="m-0 flex items-center gap-2 text-nt-meta text-[var(--k-mut)]">
      {p.icon != null && (
        <span aria-hidden="true" class="inline-flex shrink-0">
          {p.icon}
        </span>
      )}
      <span>{p.children}</span>
    </p>
  );
}

/** One look for text inputs, textareas and selects, so forms in the popup do not each restyle them. */
export const fieldClass =
  'w-full min-w-0 rounded-[12px] border border-[var(--k-line2)] bg-[var(--k-pane)] px-3 py-2 text-nt-body text-[var(--k-fg)] placeholder:text-[var(--k-mut)] focus:border-[var(--k-acc)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-acc)] disabled:opacity-40';

/** Form label: sentence case, never caps. */
export const labelClass = 'block text-nt-meta text-[var(--k-fg2)] mb-1';

/** An error line: neutral ground, bad-coloured text. */
export const errorClass =
  'text-nt-meta text-[var(--k-bad)] p-2 bg-[var(--k-paper2)] rounded-[10px] break-words';
