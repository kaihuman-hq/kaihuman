import type { StreamOp } from '@kaihuman/formats';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { buttonClass, fieldClass } from '../components/atoms.js';
import { send } from '../palette/port.js';

/** Edits go through the worker, which queues and retries them; a failure surfaces as its banner. */
export const sendOps = (ops: StreamOp[]) => {
  void send({ type: 'WORK_OPS', ops }).catch(() => {});
};

export const errorText = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

export const splitLabels = (text: string) =>
  text
    .split(',')
    .map((label) => label.trim())
    .filter((label) => label !== '');

// The panel's controls are the shared atoms' look, as class strings for the many call sites.
export const primary = buttonClass('primary', 'sm');
export const quiet = buttonClass('secondary', 'sm');
export const field = fieldClass;
export const dangerButton = buttonClass('danger', 'sm');
export const iconButton =
  'inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-nt-meta text-[var(--k-mut)] hover:bg-[var(--k-paper2)] hover:text-[var(--k-fg)] disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--k-acc)]';
/** One row of a list: the same pill-cornered hover surface as the atoms' Row, for rows with actions. */
export const rowShell =
  'min-w-0 rounded-[14px] px-4 py-3 hover:bg-[var(--k-paper2)] focus-within:bg-[var(--k-paper2)]';
export const listClass = 'm-0 flex list-none flex-col gap-0.5 p-0';

/** A stream picked from a row of choices; long names are cut and shown whole on hover. */
export function Choice({
  selected,
  onClick,
  disabled,
  children,
  title,
}: {
  selected?: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ComponentChildren;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      class={`h-7 max-w-[11rem] cursor-pointer truncate rounded-full border-0 px-3 text-nt-chip disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--k-acc)] ${
        selected
          ? 'bg-[var(--k-acc-sub)] text-[var(--k-acc-text)]'
          : 'bg-[var(--k-pane)] text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]'
      }`}
    >
      {children}
    </button>
  );
}

/** One line of text asked for in place, where a dialog would otherwise open: side panels block
 * `window.prompt`, which only dims the panel and returns nothing. */
export function InlineInput({
  label,
  placeholder,
  submit,
  initial = '',
  onSubmit,
  onCancel,
}: {
  label: string;
  placeholder?: string;
  submit: string;
  initial?: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <form
      class="flex items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value);
      }}
    >
      <input
        ref={input}
        aria-label={label}
        placeholder={placeholder}
        class={`${field} flex-1`}
        value={value}
        onInput={(event) => setValue(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onCancel();
        }}
      />
      <button type="submit" class={primary}>
        {submit}
      </button>
      <button type="button" class={iconButton} aria-label="Cancel" onClick={onCancel}>
        ✕
      </button>
    </form>
  );
}

/** Asks for a stream name in place; a blank name keeps the input open rather than adding nothing. */
export function NewStreamInput({
  onCreate,
  onCancel,
  submit = 'Add',
}: {
  onCreate: (name: string) => void;
  onCancel: () => void;
  submit?: string;
}) {
  return (
    <InlineInput
      label="New stream name"
      placeholder="Name the stream"
      submit={submit}
      onSubmit={(value) => {
        const name = value.trim();
        if (name) onCreate(name);
      }}
      onCancel={onCancel}
    />
  );
}

/** A section heading with its count kept apart from the title, so long titles never hide it. */
export function Heading({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children?: ComponentChildren;
}) {
  return (
    <div class="flex items-center gap-2 px-4 pb-1">
      <h2 class="m-0 flex min-w-0 flex-1 items-baseline gap-2 text-nt-headline text-nt-fg">
        <span class="truncate">{title}</span>
        {count !== undefined && (
          <span data-count class="text-nt-meta tabular-nums text-nt-muted">
            {count}
          </span>
        )}
      </h2>
      {children}
    </div>
  );
}
