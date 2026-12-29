import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { timerView } from '../../components/widgets/tile-controllers.js';
import type { Ctx } from './bodies.js';
import { Timer } from './timetracking-body.js';

afterEach(cleanup);

const NOW = new Date(2026, 10, 5, 10, 0, 0);
const CSV = 'iso date;time\n2026-11-05;08:00,10:00\n2026-11-02;09:00,10:30\n';

const setup = (content = CSV) => {
  const apply = vi.fn((_r: unknown) => true);
  const ctx: Ctx = { content, now: NOW, apply, error: null };
  render(<Timer view={timerView(content, NOW)} ctx={ctx} />);
  return apply;
};

describe('Timer body', () => {
  it('shows today and this week side by side', () => {
    setup();
    expect(screen.getByLabelText('Today, 2h 0m')).toBeTruthy();
    expect(screen.getByLabelText('This week, 3h 30m')).toBeTruthy();
  });

  it('applies a break button as a mutation of the file', () => {
    const apply = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Add a 30 minute break' }));
    expect(apply).toHaveBeenCalledTimes(1);
    const result = apply.mock.calls[0]?.[0] as { ok: boolean; content: string };
    expect(result.ok).toBe(true);
    expect(result.content).toContain('2026-11-05;08:00,08:45,09:15,10:00');
  });

  it('passes a rejected break to apply', () => {
    const apply = setup('iso date;time\n2026-11-05;08:00,08:10\n');
    fireEvent.click(screen.getByRole('button', { name: 'Add a 15 minute break' }));
    expect(apply.mock.calls[0]?.[0]).toMatchObject({ ok: false });
  });

  it('switches between the day list and the weekly lines', () => {
    setup();
    expect(screen.getByLabelText('Thu 5 Nov, 2h 0m')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Weeks' }));
    expect(screen.getByLabelText('Week of 2 Nov, 3h 30m')).toBeTruthy();
    expect(screen.getAllByTestId('time-line')).toHaveLength(8);
    // An empty week is not compared with the average.
    expect(screen.getByLabelText('Week of 26 Oct, 0 min')).toBeTruthy();
  });

  it('compares each finished day with the average, not the running one', () => {
    setup(
      'iso date;time\n2026-11-05;08:00,09:00\n2026-11-04;08:00,16:00\n2026-11-03;08:00,14:00\n',
    );
    expect(screen.getByText('Tick: average of finished days, 7h 0m')).toBeTruthy();
    expect(screen.getByLabelText('Wed 4 Nov, 8h 0m, +1h 0m against the average')).toBeTruthy();
    expect(screen.getByText('so far')).toBeTruthy();
  });
});
