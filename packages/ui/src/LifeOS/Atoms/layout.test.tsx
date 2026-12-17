// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { Card, CardHeader } from './Card';
import { EmptyState } from './EmptyState';
import { PageHeader, SectionHead } from './PageHeader';
import { Row } from './Row';
import { Stat } from './Stat';
import { MonoHeader, MonoLabel, MonoText } from './Typography';

const host = document.createElement('div');
document.body.appendChild(host);
afterEach(() => act(() => render(null, host)));
const mount = (ui: preact.ComponentChild) => act(() => render(ui, host));

describe('Card', () => {
  it('renders the tag it is given', () => {
    mount(<Card as="section">x</Card>);
    expect(host.querySelector('section')?.textContent).toBe('x');
  });
});

describe('CardHeader', () => {
  it('renders an h2 titled by the tooltip', () => {
    mount(
      <CardHeader
        title="quit-smoking"
        subtitle="Habit · Areas/Habits"
        tooltip="Areas/Habits/quit-smoking.md"
      />,
    );
    const h = host.querySelector('h2') as HTMLElement;
    expect(h.textContent).toBe('quit-smoking');
    expect(h.getAttribute('title')).toBe('Areas/Habits/quit-smoking.md');
    expect(host.textContent).toContain('Habit · Areas/Habits');
  });

  it('keeps a 200 char title on one line', () => {
    const long = 'a'.repeat(200);
    mount(<CardHeader title={long} />);
    expect(host.querySelector('h2')?.hasAttribute('data-truncate')).toBe(true);
    expect(host.querySelector('h2')?.textContent).toBe(long);
  });

  it('renders actions', () => {
    mount(<CardHeader title="t" actions={<Button>Go</Button>} />);
    expect(host.querySelector('button')?.textContent).toBe('Go');
  });
});

describe('PageHeader / SectionHead', () => {
  it('renders exactly one h1 with eyebrow and actions', () => {
    mount(<PageHeader title="Settings" eyebrow="Account" actions={<Button>Save</Button>} />);
    expect(host.querySelectorAll('h1')).toHaveLength(1);
    expect(host.querySelector('h1')?.textContent).toBe('Settings');
    expect(host.textContent).toContain('Account');
    expect(host.querySelector('button')).not.toBeNull();
  });

  it('SectionHead renders an h2 and meta', () => {
    mount(<SectionHead title="Today" meta="3 items" />);
    expect(host.querySelector('h2')?.textContent).toBe('Today');
    expect(host.textContent).toContain('3 items');
  });
});

describe('Row', () => {
  it('is a link with href', () => {
    mount(<Row title="A" href="/a" />);
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/a');
  });

  it('is a button with onClick', () => {
    const onClick = vi.fn();
    mount(<Row title="A" body="b" meta="m" right="r" onClick={onClick} />);
    const b = host.querySelector('button') as HTMLButtonElement;
    b.click();
    expect(onClick).toHaveBeenCalledOnce();
    expect(b.textContent).toContain('A');
    expect(b.textContent).toContain('r');
  });

  it('is static without either', () => {
    mount(<Row title="A" />);
    expect(host.querySelector('a,button')).toBeNull();
    expect(host.textContent).toBe('A');
  });
});

describe('Stat / EmptyState', () => {
  it('Stat shows value and label', () => {
    mount(<Stat value="42" label="Streak" hero />);
    expect(host.textContent).toContain('42');
    expect(host.textContent).toContain('Streak');
  });

  it('EmptyState renders title and action', () => {
    mount(
      <EmptyState
        icon={<span>i</span>}
        title="Nothing here"
        text="Add one"
        action={<Button>Add</Button>}
      />,
    );
    expect(host.textContent).toContain('Nothing here');
    expect(host.textContent).toContain('Add one');
    expect(host.querySelector('button')?.textContent).toBe('Add');
  });
});

describe('Typography', () => {
  it('keeps names and renders content with extra props', () => {
    mount(
      <div>
        <MonoHeader>H</MonoHeader>
        <MonoText data-testid="t">T</MonoText>
        <MonoLabel>L</MonoLabel>
      </div>,
    );
    expect(host.querySelector('h2')?.textContent).toBe('H');
    expect(host.querySelector('p')?.textContent).toBe('T');
    expect(host.querySelector('span')?.textContent).toBe('L');
  });
});
