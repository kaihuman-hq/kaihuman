export const Stat = ({ value, label, hero }: { value: string; label: string; hero?: boolean }) => (
  <div class="flex min-w-0 flex-col">
    <span
      class={`truncate tabular-nums text-[var(--k-fg)] ${hero ? 'text-k-title' : 'text-k-row'}`}
      data-hero={hero ? '' : undefined}
    >
      {value}
    </span>
    <span class="truncate text-k-meta text-[var(--k-mut)]">{label}</span>
  </div>
);
