import type { JSX } from 'preact';
import { cn } from '../../utils';

export const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) => {
  const move = (e: JSX.TargetedKeyboardEvent<HTMLButtonElement>, i: number) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = options[(i + step + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    const radios = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
    radios?.[(i + step + options.length) % options.length]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      class="inline-flex h-9 items-center gap-0.5 rounded-full bg-[var(--k-pane)] p-0.5"
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: styled pill segments; native radio inputs cannot be restyled this way
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            data-active={on}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => move(e, i)}
            class={cn(
              'h-8 rounded-full px-3.5 text-k-ui whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]',
              on
                ? 'bg-[var(--k-fg)] text-[var(--k-bg)]'
                : 'text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
};
