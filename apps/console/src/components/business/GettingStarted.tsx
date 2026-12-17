import { PRIMARY } from './buttons';

const STEPS = [
  ['Add a client', 'Who you work for: name, address and hourly rate.'],
  ['Track time', 'Start the timer while you work, or log hours afterwards.'],
  ['Draft an invoice', 'Unbilled time becomes invoice lines you can still edit.'],
  ['Issue and get paid', 'Issue the invoice, send or share it, then record the payment.'],
] as const;

/** First run: no clients yet, so nothing else on the dashboard can do anything. */
export function GettingStarted() {
  return (
    <section
      aria-labelledby="getting-started"
      class="space-y-4 rounded-[20px] border border-[var(--k-edge)] bg-[var(--k-card)] p-6 shadow-[var(--k-shadow-card)]"
    >
      <div class="space-y-1">
        <h2 id="getting-started" class="text-sm font-semibold">
          Start by adding your first client
        </h2>
        <p class="text-xs text-[var(--los-fg-dim)] max-w-prose">
          Everything here hangs off a client: time, offers, invoices and contracts. Once a client
          exists, this page shows what needs your attention.
        </p>
      </div>
      <ol class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([title, text], i) => (
          <li key={title} class="flex gap-2 min-w-0">
            <span
              aria-hidden="true"
              class="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--k-pane)] text-k-chip text-[var(--k-fg2)]"
            >
              {i + 1}
            </span>
            <span class="min-w-0">
              <span class="block text-xs font-semibold">{title}</span>
              <span class="block text-xs text-[var(--los-fg-dim)]">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <a href="/clients/new" class={PRIMARY}>
        Add your first client
      </a>
    </section>
  );
}
