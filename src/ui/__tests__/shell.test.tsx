import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { ActionBar } from '../ActionBar';
import { BottomSheet } from '../BottomSheet';
import { TabBar } from '../TabBar';
import { ToastHost } from '../Toast';
import { showToast, TOAST_MS, TOAST_UNDO_MS, useToast } from '../toast';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

describe('ActionBar', () => {
  it('shows one primary and an optional secondary; disabled primary does nothing but stays announced', async () => {
    const save = jest.fn();
    const next = jest.fn();
    await wrap(<ActionBar secondary={{ label: 'Save', onPress: save }} primary={{ label: 'Next · 2 to check', disabled: true, onPress: next }} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Next · 2 to check' }));
    expect(next).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Next · 2 to check' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(save).toHaveBeenCalled();
  });
});

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(async () => { await act(() => useToast.getState().clear()); jest.useRealTimers(); });

  it('shows in a live region and clears after 2.8 s', async () => {
    await wrap(<ToastHost />);
    await act(() => showToast('Stock take saved'));
    expect(screen.getByText('Stock take saved')).toBeTruthy();
    await act(() => jest.advanceTimersByTime(TOAST_MS));
    expect(screen.queryByText('Stock take saved')).toBeNull();
  });

  it('offers Undo for 5 s and tracks undo_used', async () => {
    const undo = jest.fn();
    const events: string[] = [];
    const off = onTrack((e) => events.push(e));
    await wrap(<ToastHost />);
    await act(() => showToast('Tuesday: Thai green curry', undo));
    await act(() => jest.advanceTimersByTime(TOAST_MS));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalled();
    expect(events).toContain('undo_used');
    expect(screen.queryByText('Tuesday: Thai green curry')).toBeNull();
    off();
    expect(TOAST_UNDO_MS).toBe(5000);
  });
});

describe('BottomSheet', () => {
  it('has a titled dialog and a labelled close button', async () => {
    const close = jest.fn();
    await wrap(<BottomSheet visible title="Add a recipe" onClose={close}><Text>Body</Text></BottomSheet>);
    expect(screen.getByRole('heading', { name: 'Add a recipe' })).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Close' })[0]!);
    expect(close).toHaveBeenCalled();
  });
});

describe('TabBar', () => {
  const state = {
    index: 2,
    routes: ['index', 'stock', 'plan', 'shop', 'setup', 'tonight', 'recipes', 'usual', 'items'].map((name) => ({ key: `${name}-k`, name })),
  };

  it('has five labelled tabs, marks the current one and shows dots on others', async () => {
    const go = jest.fn();
    await wrap(
      <TabBar
        {...({ state, descriptors: {}, emitter: {}, insets: metrics.insets } as unknown as BottomTabBarProps)}
        navigateToTab={go}
        dots={{ shop: 'in progress: Shop', setup: 'a recipe has unsaved changes' }}
      />,
    );
    // Home · Stock · Plan · Shop · My setup (agreed, milestone 12). Tonight, Recipes and Usual open from Home and My setup.
    expect(screen.getAllByRole('button')).toHaveLength(5);
    for (const l of ['Home', 'Stock', 'Plan']) expect(screen.getByRole('button', { name: l })).toBeTruthy();
    // The current tab hides its own dot; others announce theirs.
    expect(screen.getByRole('button', { name: 'Plan' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'My setup, a recipe has unsaved changes' }));
    expect(go).toHaveBeenCalledWith('setup-k');
    expect(screen.getByRole('button', { name: 'Shop, in progress: Shop' })).toBeTruthy();
  });
});

describe('tabs layout', () => {
  it('fires tab_viewed when switching tabs', async () => {
    const seen: unknown[] = [];
    const off = onTrack((e, p) => seen.push([e, p]));
    const { default: TabsLayout } = jest.requireActual('../../app/(tabs)/_layout');
    const Blank = () => null;
    await renderRouter(
      { '(tabs)/_layout': TabsLayout, '(tabs)/index': Blank, '(tabs)/tonight': Blank, '(tabs)/stock': Blank, '(tabs)/plan': Blank, '(tabs)/shop': Blank, '(tabs)/setup': Blank, '(tabs)/recipes': Blank, '(tabs)/usual': Blank, '(tabs)/items': Blank },
      { initialUrl: '/' },
    );
    await screen.findByRole('button', { name: 'Stock' });
    await fireEvent.press(screen.getByRole('button', { name: 'Stock' }));
    await act(async () => {});
    off();
    expect(seen).toEqual([['tab_viewed', { tab: 'home' }], ['tab_viewed', { tab: 'stock' }]]);
  });
});
