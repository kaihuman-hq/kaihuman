import { render } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionLogForm } from './ActionLogForm';

describe('ActionLogForm', () => {
  const host = document.createElement('div');
  afterEach(() => render(null, host));

  it('lets every control span the full width of the popup', () => {
    render(<ActionLogForm onAdd={() => {}} status="idle" errorMessage={null} />, host);
    const form = host.querySelector('form') as HTMLFormElement;
    // A right padding on the form left its controls short of the popup's other fields.
    expect(form.className).not.toMatch(/\bp[rx]-/);
    for (const el of host.querySelectorAll('textarea, input, button')) {
      expect(el.className).toContain('w-full');
    }
  });
});
