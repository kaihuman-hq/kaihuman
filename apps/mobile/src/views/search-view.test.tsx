import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo, Keyboard, Platform } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SearchDoc } from '../search/documents.js';
import type { SearchGroup } from '../search/search.js';
import { PILL_HEIGHT, PILL_RADIUS, SearchView, type SearchViewProps } from './search-view.js';

afterEach(cleanup);

const doc = (title: string, over: Partial<SearchDoc> = {}): SearchDoc => ({
  id: title,
  kind: 'todo',
  title,
  path: 'a.todos.md',
  target: { type: 'route', href: '/board/todo?id=a' },
  ...over,
});

const groups: SearchGroup[] = [
  {
    kind: 'todo',
    label: 'Todos',
    total: 12,
    results: [
      {
        doc: doc('Fix build', { subtitle: 'backlog · a.todos.md' }),
        title: [
          { text: 'Fix', match: true },
          { text: ' build', match: false },
        ],
      },
    ],
  },
  {
    kind: 'note',
    label: 'Notes',
    total: 1,
    results: [
      {
        doc: doc('Plans', { kind: 'note' }),
        title: [{ text: 'Plans', match: false }],
        snippet: [
          { text: '…about the ', match: false },
          { text: 'fix', match: true },
          { text: ' soon…', match: false },
        ],
      },
    ],
  },
];

const props = (over: Partial<SearchViewProps> = {}): SearchViewProps => ({
  query: 'fix',
  onQueryChange: vi.fn(),
  groups,
  recents: [],
  onOpen: vi.fn(),
  onPickRecent: vi.fn(),
  onClearRecents: vi.fn(),
  onRemoveRecent: vi.fn(),
  onSubmit: vi.fn(),
  ...over,
});

const scrollTo = vi.fn();
let scrollProps: Record<string, any> = {};
vi.mock('react-native', async (orig) => {
  const rn = await orig<typeof import('react-native')>();
  const React = await import('react');
  const ScrollView = React.forwardRef<unknown, Record<string, unknown>>((p, ref) => {
    scrollProps = p;
    React.useImperativeHandle(ref, () => ({ scrollTo }));
    return React.createElement(rn.ScrollView, p);
  });
  return { ...rn, ScrollView };
});

describe('SearchView', () => {
  it('autofocuses a bottom pill field below the results', () => {
    render(<SearchView {...props()} />);
    const input = screen.getByLabelText('Search') as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    const results = screen.getByText('Todos (12)');
    // The field follows the results in layout order, so it sits at the bottom above the tab bar.
    expect(results.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('search-bar')).toBeTruthy();
    expect(PILL_RADIUS).toBe(PILL_HEIGHT / 2);
  });

  it('keeps the pill clear of the screen edge', () => {
    render(<SearchView {...props()} />);
    const dock = getComputedStyle(screen.getByTestId('search-pill-dock'));
    expect(Number.parseFloat(dock.paddingBottom)).toBeGreaterThan(0);
  });

  it('rests the pill on the keyboard and drops the ＋ clearance while it is up', async () => {
    const handlers: Record<string, (e: unknown) => void> = {};
    const spy = vi.spyOn(Keyboard, 'addListener').mockImplementation(((
      name: string,
      fn: (e: unknown) => void,
    ) => {
      handlers[name] = fn;
      return { remove: () => {} };
    }) as typeof Keyboard.addListener);
    const measure = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ x: 0, y: 0, top: 0, left: 0, width: 390, height: 760 } as DOMRect);
    render(<SearchView {...props()} />);
    act(() => handlers.keyboardDidShow?.({ endCoordinates: { screenY: 508 }, duration: 0 }));
    const dock = () =>
      Number.parseFloat(getComputedStyle(screen.getByTestId('search-pill-dock')).paddingBottom);
    // Container bottom 760 − keyboard top 508 = 252 overlap, plus a small gap and no ＋ clearance.
    await waitFor(() => expect(dock()).toBeGreaterThan(252));
    expect(dock()).toBeLessThan(252 + 16);
    act(() => handlers.keyboardDidHide?.({ duration: 0 }));
    expect(dock()).toBeGreaterThan(0);
    expect(dock()).toBeLessThan(252);
    spy.mockRestore();
    measure.mockRestore();
  });

  it('clears the query from the pill', () => {
    const onQueryChange = vi.fn();
    render(<SearchView {...props({ onQueryChange })} />);
    fireEvent.click(screen.getByLabelText('Clear search'));
    expect(onQueryChange).toHaveBeenCalledWith('');
  });

  it('hides the clear button for an empty query', () => {
    render(<SearchView {...props({ query: '' })} />);
    expect(screen.queryByLabelText('Clear search')).toBeNull();
  });

  const scrolled = (y: number) =>
    act(() => scrollProps.onScroll({ nativeEvent: { contentOffset: { y } } }));
  const dragged = () => act(() => scrollProps.onScrollBeginDrag());

  it('does not scroll on mount, which would hide the first row under a large title', () => {
    scrollTo.mockClear();
    render(<SearchView {...props({ query: '', groups: [], recents: ['a'] })} />);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('keeps the scroll position when the query changes before any drag', () => {
    const { rerender } = render(<SearchView {...props({ query: 'f' })} />);
    scrollTo.mockClear();
    rerender(<SearchView {...props({ query: 'fi' })} />);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls back to the native resting offset once the user has dragged, then not again', () => {
    const { rerender } = render(<SearchView {...props({ query: 'f' })} />);
    scrolled(-96);
    dragged();
    scrolled(300);
    scrollTo.mockClear();
    rerender(<SearchView {...props({ query: 'fi' })} />);
    expect(scrollTo).toHaveBeenCalledWith({ y: -96, animated: false });
    scrollTo.mockClear();
    rerender(<SearchView {...props({ query: 'fix' })} />);
    expect(scrollTo).not.toHaveBeenCalled();
    rerender(<SearchView {...props({ query: 'fix' })} />);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('turns off the scroll view keyboard inset because the pill is docked by the view', () => {
    const ios = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(<SearchView {...props()} />);
    expect(scrollProps.automaticallyAdjustKeyboardInsets).toBe(false);
    ios.mockRestore();
  });

  it('shows Cancel only while the field is focused and it clears and dismisses', () => {
    const onQueryChange = vi.fn();
    const dismiss = vi.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    render(<SearchView {...props({ onQueryChange })} />);
    const input = screen.getByLabelText('Search');
    act(() => input.blur());
    expect(screen.queryByLabelText('Cancel')).toBeNull();
    act(() => input.focus());
    fireEvent.click(screen.getByLabelText('Cancel'));
    expect(onQueryChange).toHaveBeenCalledWith('');
    expect(dismiss).toHaveBeenCalled();
    expect(document.activeElement).not.toBe(input);
    dismiss.mockRestore();
  });

  // Regression: a web text input has an intrinsic width, so without `minWidth: 0` the pill outgrew
  // the row and its clear glyph drew over Cancel.
  it('lets the pill shrink so the clear glyph stays clear of Cancel', () => {
    render(<SearchView {...props({ query: 'fix' })} />);
    act(() => screen.getByLabelText('Search').focus());
    expect(getComputedStyle(screen.getByLabelText('Search')).minWidth).toBe('0px');
    expect(getComputedStyle(screen.getByLabelText('Cancel')).flexShrink).toBe('0');
  });

  it('removes one recent search with its own button', () => {
    const onRemoveRecent = vi.fn();
    const onPickRecent = vi.fn();
    render(
      <SearchView
        {...props({
          query: '',
          groups: [],
          recents: ['alpha', 'beta'],
          onRemoveRecent,
          onPickRecent,
        })}
      />,
    );
    fireEvent.click(screen.getByLabelText('Remove beta'));
    expect(onRemoveRecent).toHaveBeenCalledWith('beta');
    expect(onPickRecent).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Clear recent searches')).toBeTruthy();
  });

  it('announces the result count when results change for a non-empty query', () => {
    const announce = vi
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    const { rerender } = render(<SearchView {...props()} />);
    expect(announce).toHaveBeenLastCalledWith('13 results');
    rerender(<SearchView {...props({ query: 'zzz', groups: [] })} />);
    expect(announce).toHaveBeenLastCalledWith('No results');
    announce.mockClear();
    rerender(<SearchView {...props({ query: '', groups: [], recents: ['a'] })} />);
    expect(announce).not.toHaveBeenCalled();
    announce.mockRestore();
  });

  it('renders grouped results with counted headers', () => {
    render(<SearchView {...props()} />);
    expect(screen.getByText('Todos (12)')).toBeTruthy();
    expect(screen.getByText('Notes (1)')).toBeTruthy();
    expect(screen.getByText('backlog · a.todos.md')).toBeTruthy();
  });

  it('renders matched segments separately so they can be emphasised', () => {
    render(<SearchView {...props()} />);
    expect(screen.getAllByTestId('match').map((el) => el.textContent)).toEqual(['Fix', 'fix']);
    expect(screen.getByText('…about the')).toBeTruthy();
  });

  it('opens a result when tapped', () => {
    const onOpen = vi.fn();
    render(<SearchView {...props({ onOpen })} />);
    fireEvent.click(screen.getByLabelText('Fix build'));
    expect(onOpen).toHaveBeenCalledWith(groups[0]?.results[0]?.doc);
  });

  it('shows recent searches for an empty query and picks and clears them', () => {
    const onPickRecent = vi.fn();
    const onClearRecents = vi.fn();
    render(
      <SearchView
        {...props({
          query: '',
          groups: [],
          recents: ['alpha', 'beta'],
          onPickRecent,
          onClearRecents,
        })}
      />,
    );
    fireEvent.click(screen.getByText('beta'));
    expect(onPickRecent).toHaveBeenCalledWith('beta');
    fireEvent.click(screen.getByText('Clear'));
    expect(onClearRecents).toHaveBeenCalled();
  });

  it('shows a hint with nothing typed and no recents', () => {
    render(<SearchView {...props({ query: '', groups: [], recents: [] })} />);
    expect(screen.getByText('Search todos, ideas, wiki, files…')).toBeTruthy();
  });

  it('shows the no-results state', () => {
    render(<SearchView {...props({ query: 'zzz', groups: [] })} />);
    expect(screen.getByText('No results for “zzz”')).toBeTruthy();
  });

  it('reports the query when the keyboard Search key is pressed', () => {
    const onSubmit = vi.fn();
    render(<SearchView {...props({ onSubmit })} />);
    fireEvent.keyDown(screen.getByLabelText('Search'), { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledWith('fix');
  });

  it('reports typed text', () => {
    const onQueryChange = vi.fn();
    render(<SearchView {...props({ onQueryChange })} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'abc' } });
    expect(onQueryChange).toHaveBeenCalledWith('abc');
  });
});
