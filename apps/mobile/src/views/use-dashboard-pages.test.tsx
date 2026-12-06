import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DashboardPage } from '../screens/dashboards.js';
import { resetDashboardSnapshot, useDashboardPages } from './use-dashboard-pages.js';

afterEach(cleanup);
beforeEach(resetDashboardSnapshot);

const page = (content: string): DashboardPage => ({
  id: 'p',
  name: 'P',
  files: [{ path: 'a.md', content }],
});

function Probe({
  load,
  rev,
  onRender,
}: {
  load: () => Promise<{ pages: DashboardPage[]; defaulted: boolean }>;
  rev: number;
  onRender: () => void;
}) {
  const d = useDashboardPages({ load, rev, cacheKey: 'o/r' });
  onRender();
  return <div>{d.loading ? 'loading' : `loaded:${d.pages[0]?.files[0]?.content}`}</div>;
}

describe('useDashboardPages', () => {
  it('a second mount with pages in memory starts without the loading state', async () => {
    const load = async () => ({ pages: [page('x')], defaulted: false });
    const first = render(<Probe load={load} rev={0} onRender={() => {}} />);
    await waitFor(() => expect(screen.getByText('loaded:x')).toBeTruthy());
    first.unmount();
    render(<Probe load={() => new Promise(() => {})} rev={0} onRender={() => {}} />);
    expect(screen.queryByText('loading')).toBeNull();
    expect(screen.getByText('loaded:x')).toBeTruthy();
  });

  it('a different repo does not reuse the snapshot', async () => {
    const load = async () => ({ pages: [page('x')], defaulted: false });
    const first = render(<Probe load={load} rev={0} onRender={() => {}} />);
    await waitFor(() => expect(screen.getByText('loaded:x')).toBeTruthy());
    first.unmount();
    function Other() {
      const d = useDashboardPages({
        load: () => new Promise(() => {}),
        rev: 0,
        cacheKey: 'o/other',
      });
      return <div>{d.loading ? 'loading' : 'loaded'}</div>;
    }
    render(<Other />);
    expect(screen.getByText('loading')).toBeTruthy();
  });

  it('a reload with equal content does not re-render', async () => {
    const load = vi.fn(async () => ({ pages: [page('x')], defaulted: false }));
    const onRender = vi.fn();
    const { rerender } = render(<Probe load={load} rev={0} onRender={onRender} />);
    await waitFor(() => expect(screen.getByText('loaded:x')).toBeTruthy());
    const settled = onRender.mock.calls.length;
    rerender(<Probe load={load} rev={1} onRender={onRender} />);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await act(async () => {});
    // One render for the rerender itself; the equal reload adds none.
    expect(onRender.mock.calls.length).toBe(settled + 1);
  });

  it('a reload with changed content re-renders with it', async () => {
    let text = 'x';
    const load = async () => ({ pages: [page(text)], defaulted: false });
    const { rerender } = render(<Probe load={load} rev={0} onRender={() => {}} />);
    await waitFor(() => expect(screen.getByText('loaded:x')).toBeTruthy());
    text = 'y';
    rerender(<Probe load={load} rev={1} onRender={() => {}} />);
    await waitFor(() => expect(screen.getByText('loaded:y')).toBeTruthy());
  });
});
