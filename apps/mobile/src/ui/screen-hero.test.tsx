import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DockInsetContext } from './dock-inset.js';
import { Section } from './list.js';
import { Screen } from './screen.js';

afterEach(cleanup);

describe('Screen hero', () => {
  it('draws meta line, title and summary under the tabs', () => {
    render(
      <DockInsetContext.Provider value={140}>
        <Screen title="Ideas" summary="Seeds and status.">
          <span>body</span>
        </Screen>
      </DockInsetContext.Provider>,
    );
    expect(screen.getByTestId('screen-hero')).toBeTruthy();
    expect(screen.getByText('Ideas')).toBeTruthy();
    expect(screen.getByText('Seeds and status.')).toBeTruthy();
    expect(screen.getByText(/ · Good /)).toBeTruthy();
  });

  it('draws no hero outside the tabs', () => {
    render(
      <Screen title="Ideas">
        <span>body</span>
      </Screen>,
    );
    expect(screen.queryByTestId('screen-hero')).toBeNull();
  });
});

describe('Section', () => {
  it('puts the title and count chip inside the card', () => {
    render(
      <Section header="Needs you" count={6}>
        <span>row</span>
      </Section>,
    );
    expect(screen.getByText('Needs you')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
  });
});
