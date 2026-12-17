/** The business sub-pages. The main console nav links to `/business`; this row links onward. */
export const BUSINESS_SECTIONS = [
  { href: '/business', label: 'Overview' },
  { href: '/clients', label: 'Clients' },
  { href: '/business/pipeline', label: 'Pipeline' },
  { href: '/business/invoices', label: 'Invoices' },
  { href: '/business/documents', label: 'Documents' },
  { href: '/business/expenses', label: 'Expenses' },
  { href: '/business/shared', label: 'Shared files' },
] as const;

export type BusinessSection = (typeof BUSINESS_SECTIONS)[number]['href'];

export function BusinessNav({ current }: { current: BusinessSection }) {
  return (
    <nav aria-label="Business sections">
      <ul class="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-[20px] bg-[var(--k-pane)] p-0.5">
        {BUSINESS_SECTIONS.map((s) => (
          <li key={s.href}>
            <a
              href={s.href}
              aria-current={s.href === current ? 'page' : undefined}
              class={`inline-flex h-8 items-center rounded-full px-3.5 text-k-ui whitespace-nowrap transition-colors ${
                s.href === current
                  ? 'bg-[var(--k-fg)] text-[var(--k-bg)]'
                  : 'text-[var(--k-fg2)] hover:bg-[var(--k-paper2)]'
              }`}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
