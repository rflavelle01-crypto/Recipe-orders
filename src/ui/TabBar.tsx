import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ComponentType } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { TabId } from '@/analytics/events';

import { HomeIcon, PlanIcon, SetupIcon, ShopIcon, StockIcon } from './icons';
import { Tap } from './Tap';
import { Text } from './Text';
import { ToastHost } from './Toast';
import { colour, font } from './tokens';

/** The tab bar (agreed, milestone 12): Home · Stock · Plan · Shop · My setup. */
export const TABS: { route: string; id: TabId; label: string; Icon: ComponentType<{ color: string }> }[] = [
  { route: 'index', id: 'home', label: 'Home', Icon: HomeIcon },
  { route: 'stock', id: 'stock', label: 'Stock', Icon: StockIcon },
  { route: 'plan', id: 'plan', label: 'Plan', Icon: PlanIcon },
  { route: 'shop', id: 'shop', label: 'Shop', Icon: ShopIcon },
  { route: 'setup', id: 'setup', label: 'My setup', Icon: SetupIcon },
];

/** Screens without a tab of their own, and the tab they sit under. */
export const PARENT_TAB: Record<string, string> = { tonight: 'index', recipes: 'setup', usual: 'setup', items: 'setup' };

/** Dots and their screen-reader notes, keyed by tab id. */
export type TabDots = Partial<Record<TabId, string>>;

type Props = BottomTabBarProps & { dots: TabDots; /** A tab was tapped (rather than a screen sending you there). */ onTab?: () => void };

export function TabBar({ state, navigateToTab, dots, onTab }: Props) {
  const insets = useSafeAreaInsets();
  const shown = state.routes[state.index]?.name ?? '';
  const currentRoute = PARENT_TAB[shown] ?? shown;
  return (
    <View style={{ backgroundColor: colour.surface, borderTopWidth: 1, borderTopColor: colour.border }}>
      <ToastHost />
      <View
        role="navigation"
        aria-label="Main"
        style={{ flexDirection: 'row', paddingTop: 4, paddingHorizontal: 4, paddingBottom: Math.max(14, insets.bottom), width: '100%', maxWidth: 600, alignSelf: 'center' }}
      >
        {TABS.map(({ route, id, label, Icon }) => {
          const r = state.routes.find((x) => x.name === route);
          if (!r) return null;
          const current = currentRoute === route;
          const note = current ? undefined : dots[id];
          const tint = current ? colour.primary : colour.muted;
          return (
            <Tap
              key={route}
              current={current ? 'page' : undefined}
              accessibilityState={{ selected: current }}
              accessibilityLabel={note ? `${label}, ${note}` : label}
              onPress={() => {
                onTab?.();
                navigateToTab(r.key);
              }}
              style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 }}
            >
              <View style={{ position: 'relative' }}>
                <Icon color={tint} />
                {note ? (
                  <View
                    aria-hidden
                    style={{ position: 'absolute', top: -2, right: -6, width: 10, height: 10, borderRadius: 5, backgroundColor: colour.error, borderWidth: 2, borderColor: colour.surface }}
                  />
                ) : null}
              </View>
              <Text style={{ fontSize: 11, fontFamily: font.medium, color: tint }}>{label}</Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}
