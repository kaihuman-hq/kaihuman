// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button, IconButton } from './Button';
import { Chip } from './Chip';
import { Field, Select, Textarea } from './Field';
import { Kbd } from './Kbd';
import { Segmented } from './Segmented';

const host = document.createElement('div');
document.body.appendChild(host);
afterEach(() => act(() => render(null, host)));
const mount = (ui: preact.ComponentChild) => act(() => render(ui, host));

describe('Button', () => {
  it('defaults to a secondary md button of type button', () => {
    mount(<Button>Save</Button>);
    const b = host.querySelector('button') as HTMLButtonElement;
    expect(b.type).toBe('button');
    expect(b.dataset.kind).toBe('secondary');
    expect(b.dataset.size).toBe('md');
  });

  it('does not fire click when disabled', () => {
    const onClick = vi.fn();
    mount(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );
    (host.querySelector('button') as HTMLButtonElement).click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('calls onClick when enabled', () => {
    const onClick = vi.fn();
    mount(<Button onClick={onClick}>Save</Button>);
    (host.querySelector('button') as HTMLButtonElement).click();
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('IconButton', () => {
  it('labels itself for assistive tech and tooltip', () => {
    mount(<IconButton label="Expand">+</IconButton>);
    const b = host.querySelector('button') as HTMLButtonElement;
    expect(b.getAttribute('aria-label')).toBe('Expand');
    expect(b.title).toBe('Expand');
    expect(b.dataset.size).toBe('40');
  });
});

describe('Segmented', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
    { value: 'c', label: 'Gamma' },
  ];

  it('renders one named radiogroup with the checked option marked', () => {
    mount(<Segmented label="View" options={options} value="b" onChange={() => {}} />);
    const groups = host.querySelectorAll('[role="radiogroup"]');
    expect(groups).toHaveLength(1);
    expect(groups[0]?.getAttribute('aria-label')).toBe('View');
    const radios = [...host.querySelectorAll('[role="radio"]')];
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
  });

  it('calls onChange on click', () => {
    const onChange = vi.fn();
    mount(<Segmented label="View" options={options} value="a" onChange={onChange} />);
    (host.querySelectorAll('[role="radio"]')[2] as HTMLElement).click();
    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('moves with arrow keys and wraps', () => {
    const onChange = vi.fn();
    mount(<Segmented label="View" options={options} value="c" onChange={onChange} />);
    const radios = host.querySelectorAll('[role="radio"]');
    act(() => {
      radios[2]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith('a');
    act(() => {
      radios[2]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith('b');
  });
});

describe('Field', () => {
  it('links label to input, select and textarea', () => {
    mount(
      <div>
        <Field label="Name" />
        <Select label="Kind">
          <option>x</option>
        </Select>
        <Textarea label="Notes" />
      </div>,
    );
    for (const l of ['Name', 'Kind', 'Notes']) {
      const el = [...host.querySelectorAll('label')].find((x) => x.textContent === l);
      expect(el?.htmlFor).toBeTruthy();
      expect(host.querySelector(`#${el?.htmlFor}`)).not.toBeNull();
    }
  });
});

describe('Chip', () => {
  it('renders a hue dot for kind label', () => {
    mount(
      <Chip kind="label" hue={120}>
        Work
      </Chip>,
    );
    expect(host.querySelector('[data-dot]')).not.toBeNull();
    expect((host.firstElementChild as HTMLElement).dataset.kind).toBe('label');
  });

  it('has no dot for neutral', () => {
    mount(<Chip>Plain</Chip>);
    expect(host.querySelector('[data-dot]')).toBeNull();
    expect((host.firstElementChild as HTMLElement).dataset.kind).toBe('neutral');
  });
});

describe('Kbd', () => {
  it('renders a kbd element', () => {
    mount(<Kbd>K</Kbd>);
    expect(host.querySelector('kbd')?.textContent).toBe('K');
  });
});
