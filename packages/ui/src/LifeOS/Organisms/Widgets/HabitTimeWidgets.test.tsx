// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HabitTrackerWidget } from './HabitTrackerWidget';
import { TimeTrackingWidget } from './TimeTrackingWidget';

const host = document.createElement('div');
document.body.appendChild(host);
afterEach(() => act(() => render(null, host)));
const mount = (ui: preact.ComponentChild) => act(() => render(ui, host));
const buttons = () => [...host.querySelectorAll('button')];
const byText = (t: string) => buttons().find((b) => b.textContent?.trim() === t);

describe('HabitTrackerWidget', () => {
  it('check-in is secondary and calls onChange', () => {
    const onChange = vi.fn();
    mount(<HabitTrackerWidget content="" mode="SMALL" onChange={onChange} />);
    const b = byText('Check in today') as HTMLButtonElement;
    expect(b.dataset.kind).toBe('secondary');
    act(() => b.click());
    expect(onChange).toHaveBeenCalledOnce();
  });
});

describe('TimeTrackingWidget', () => {
  const csv = 'iso date;time\n2026-09-22;08:00,17:00\n';

  it('Start is a secondary button and toggles', () => {
    const onChange = vi.fn();
    mount(<TimeTrackingWidget content={csv} mode="SMALL" onChange={onChange} />);
    const b = byText('Start') as HTMLButtonElement;
    expect(b.dataset.kind).toBe('secondary');
    act(() => b.click());
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('shows Stop and a running marker while a timer runs', () => {
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    mount(
      <TimeTrackingWidget
        content={`iso date;time\n${iso};08:00\n`}
        mode="SMALL"
        onChange={vi.fn()}
      />,
    );
    expect(byText('Stop')?.dataset.kind).toBe('secondary');
    expect(host.querySelector('[aria-label="Running"]')).not.toBeNull();
  });

  it('lists a + n more row past five entries', () => {
    const rows = Array.from({ length: 8 }, (_, i) => `2026-09-${10 + i};08:00,09:00`).join('\n');
    mount(
      <TimeTrackingWidget content={`iso date;time\n${rows}\n`} mode="SMALL" onChange={vi.fn()} />,
    );
    expect(host.textContent).toContain('+ 3 more');
  });

  it('pause presets have accessible names', () => {
    mount(<TimeTrackingWidget content={csv} mode="SMALL" onChange={vi.fn()} />);
    expect(host.querySelector('[aria-label="Add 15 minute pause"]')).not.toBeNull();
  });
});
