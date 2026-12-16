import { type ComponentChild, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button, Chip, fieldClass, IconButton, Row, SectionHead, Segmented } from './atoms';

let host: HTMLDivElement | undefined;
function mount(vnode: ComponentChild): HTMLElement {
  host = document.createElement('div');
  document.body.appendChild(host);
  render(vnode, host);
  return host;
}
const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('atoms', () => {
  afterEach(() => {
    if (host) render(null, host);
    host?.remove();
    host = undefined;
  });

  it('Button defaults to type=button and secondary', () => {
    const b = mount(<Button>Go</Button>).querySelector('button');
    expect(b?.getAttribute('type')).toBe('button');
    expect(b?.getAttribute('data-kind')).toBe('secondary');
  });

  it('IconButton carries aria-label', () => {
    const b = mount(<IconButton label="Close">x</IconButton>).querySelector('button');
    expect(b?.getAttribute('aria-label')).toBe('Close');
  });

  it('Row is a link with href and a button with onClick', () => {
    expect(
      mount(<Row title="A" href="https://x.dev" />)
        .querySelector('a')
        ?.getAttribute('href'),
    ).toBe('https://x.dev');
    const onClick = vi.fn();
    const b = mount(<Row title="B" onClick={onClick} />).querySelector('button');
    expect(b).not.toBeNull();
    if (b) click(b);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('Row title truncates and keeps the full text in title', () => {
    const long = 'x'.repeat(200);
    const el = mount(<Row title={long} />).querySelector('[data-truncate]');
    expect(el?.getAttribute('title')).toBe(long);
  });

  it('Segmented is a radiogroup and reports changes', () => {
    const onChange = vi.fn();
    const root = mount(
      <Segmented
        label="Kind"
        value="a"
        onChange={onChange}
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
      />,
    );
    expect(root.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Kind');
    const radios = root.querySelectorAll('[role="radio"]');
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    expect(radios[1].getAttribute('aria-checked')).toBe('false');
    click(radios[1]);
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('Chip label kind shows a dot', () => {
    const root = mount(
      <Chip kind="label" hue={120}>
        env
      </Chip>,
    );
    expect(root.querySelector('[data-dot]')).not.toBeNull();
  });

  it('SectionHead renders h2', () => {
    const h = mount(<SectionHead title="Pinned" meta="3" />).querySelector('h2');
    expect(h?.textContent).toBe('Pinned');
  });
});

describe('Row hint', () => {
  it('shows the hint as the row tooltip', () => {
    const row = mount(<Row title="Read" hint="https://example.com/a" />).querySelector(
      '[data-kind=row]',
    );
    expect(row?.getAttribute('title')).toBe('https://example.com/a');
  });
});

describe('fieldClass', () => {
  it('is 12px rounded and shows a 2px accent focus ring offset 2', () => {
    expect(fieldClass).toContain('rounded-[12px]');
    expect(fieldClass).toContain('focus-visible:outline-2');
    expect(fieldClass).toContain('focus-visible:outline-[var(--k-acc)]');
    expect(fieldClass).toContain('focus-visible:outline-offset-2');
  });
});
