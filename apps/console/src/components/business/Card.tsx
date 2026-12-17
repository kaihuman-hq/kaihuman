import { Card as CardAtom, SectionHead } from '@kaihuman/ui';
import type { ComponentChildren } from 'preact';

/** A titled section on the Card atom; `empty` renders the one-line muted note instead of the children. */
export function Card(props: { title: string; empty?: string; children?: ComponentChildren }) {
  return (
    <CardAtom as="section" class="min-w-0">
      <SectionHead title={props.title} />
      {props.empty !== undefined ? (
        <p class="text-k-meta text-[var(--k-mut)]">{props.empty}</p>
      ) : (
        props.children
      )}
    </CardAtom>
  );
}
