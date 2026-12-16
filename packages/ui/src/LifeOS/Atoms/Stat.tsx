export const Stat = ({
  value,
  label,
  hero,
  bad,
}: {
  value: string;
  label: string;
  hero?: boolean;
  /** Renders the value in the error colour, for negative amounts. */
  bad?: boolean;
}) => (
  <div class="flex min-w-0 flex-col">
    <span
      class={`truncate tabular-nums ${bad ? 'text-[var(--k-bad)]' : 'text-[var(--k-fg)]'} ${hero ? 'text-k-title' : 'text-k-row'}`}
      data-hero={hero ? '' : undefined}
    >
      {value}
    </span>
    <span class="truncate text-k-meta text-[var(--k-mut)]">{label}</span>
  </div>
);
