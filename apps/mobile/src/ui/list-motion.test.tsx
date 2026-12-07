import { cleanup, render } from '@testing-library/react';
import { createElement, useContext, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({ animate: [] as (boolean | undefined)[] }));

vi.mock('./motion.js', async () => {
  const actual = await vi.importActual<typeof import('./motion.js')>('./motion.js');
  return {
    ...actual,
    MotionItem: (props: { animate?: boolean; children?: unknown }) => {
      seen.animate.push(props.animate);
      return actual.MotionItem(props as Parameters<typeof actual.MotionItem>[0]);
    },
  };
});

import { ListRow, RowPosition, Section } from './list.js';

afterEach(() => {
  cleanup();
  seen.animate = [];
});

const titles = (n: number) => Array.from({ length: n }, (_, i) => `Row ${i}`);
// Keyless rows exercise the index fallback of the row key (titles can repeat, so they are not keys).
const rows = (n: number) => titles(n).map((t) => createElement(ListRow, { title: t }));

describe('Section row animation', () => {
  it('keeps layout animation for 30 rows', () => {
    render(<Section animated>{rows(30)}</Section>);
    expect(seen.animate).toHaveLength(30);
    expect(seen.animate.every((a) => a === true)).toBe(true);
  });

  it('drops layout animation for 31 rows', () => {
    render(<Section animated>{rows(31)}</Section>);
    expect(seen.animate).toHaveLength(31);
    expect(seen.animate.every((a) => a === false)).toBe(true);
  });
});

describe('Section row context', () => {
  it('does not re-render context consumers when the parent re-renders', () => {
    let renders = 0;
    const Probe = () => {
      renders++;
      useContext(RowPosition);
      return null;
    };
    const probes = [<Probe key="a" />, <Probe key="b" />];
    let bump = () => {};
    const Parent = () => {
      const [n, setN] = useState(0);
      bump = () => setN(n + 1);
      return <Section>{probes}</Section>;
    };
    render(<Parent />);
    expect(renders).toBe(2);
    bump();
    // Same element references and same context value: React skips the consumers.
    expect(renders).toBe(2);
  });
});
