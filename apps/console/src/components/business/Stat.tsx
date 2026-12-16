import { Card } from '@kaihuman/ui';

export function Stat(props: { label: string; value: string; tone?: 'warning'; hint?: string }) {
  return (
    <Card class="min-w-0 !p-4">
      <dl class="min-w-0">
        <dt class="text-k-meta text-[var(--k-mut)]">{props.label}</dt>
        <dd
          class={`mt-1 text-k-headline break-words ${
            props.tone === 'warning' ? 'text-[var(--k-warn)]' : 'text-[var(--k-fg)]'
          }`}
        >
          {props.value}
        </dd>
        {props.hint && (
          <dd class="mt-1 text-k-meta text-[var(--k-mut)] break-words">{props.hint}</dd>
        )}
      </dl>
    </Card>
  );
}
