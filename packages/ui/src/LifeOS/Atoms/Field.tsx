import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';
import { cn } from '../../utils';

const CONTROL =
  'w-full rounded-xl border border-[var(--k-line2)] bg-[var(--k-bg)] px-3 text-k-body text-[var(--k-fg)] placeholder:text-[var(--k-mut)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-acc)] disabled:opacity-40';

const Labelled = ({
  label,
  id,
  children,
}: {
  label?: string;
  id: string;
  children: ComponentChildren;
}) =>
  label ? (
    <div class="flex flex-col gap-1.5">
      <label for={id} class="text-k-meta text-[var(--k-mut)]">
        {label}
      </label>
      {children}
    </div>
  ) : (
    children
  );

export const Field = ({
  label,
  class: cls,
  id,
  ...rest
}: JSX.InputHTMLAttributes<HTMLInputElement> & { label?: string; class?: string }) => {
  const auto = useId();
  const fid = typeof id === 'string' ? id : auto;
  return (
    <Labelled label={label} id={fid}>
      <input {...rest} id={fid} class={cn(CONTROL, 'h-10', cls)} />
    </Labelled>
  );
};

export const Select = ({
  label,
  class: cls,
  id,
  children,
  ...rest
}: JSX.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; class?: string }) => {
  const auto = useId();
  const fid = typeof id === 'string' ? id : auto;
  return (
    <Labelled label={label} id={fid}>
      <select {...rest} id={fid} class={cn(CONTROL, 'h-10', cls)}>
        {children}
      </select>
    </Labelled>
  );
};

export const Textarea = ({
  label,
  class: cls,
  id,
  ...rest
}: JSX.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; class?: string }) => {
  const auto = useId();
  const fid = typeof id === 'string' ? id : auto;
  return (
    <Labelled label={label} id={fid}>
      <textarea {...rest} id={fid} class={cn(CONTROL, 'min-h-20 py-2', cls)} />
    </Labelled>
  );
};
