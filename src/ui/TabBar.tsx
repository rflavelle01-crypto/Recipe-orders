import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ComponentType } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { TabId } from '@/analytics/events';

import { HomeIcon, PlanIcon, RecipesIcon, TonightIcon, UsualIcon } from './icons';
import { Tap } from './Tap';
import { Text } from './Text';
import { ToastHost } from './Toast';
import { colour, font } from './tokens';

export const TABS: { route: string; id: TabId; label: string; Icon: ComponentType<{ color: string }> }[] = [
  { route: 'index', id: 'home', label: 'Home', Icon: HomeIcon },
  { route: 'tonight', id: 'tonight', label: 'Tonight', Icon: TonightIcon },
  { route: 'plan', id: 'plan', label: 'Plan', Icon: PlanIcon },
  { route: 'recipes', id: 'recipes', label: 'Recipes', Icon: RecipesIcon },
  { route: 'usual', id: 'usual', label: 'Usual', Icon: UsualIcon },
];

/** Dots and their screen-reader notes, keyed by tab id. */
export type TabDots = Partial<Record<TabId, string>>;

type Props = BottomTabBarProps & { dots: TabDots };

export function TabBar({ state, navigateToTab, dots }: Props) {
  const insets = useSafeAreaInsets();
  const currentRoute = state.routes[state.index]?.name;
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
              onPress={() => navigateToTab(r.key)}
              style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 }}
            >
              <View style={{ position: 'relative' }}>
                <Icon color={tint} />
                {note ? (
                  <View
                    aria-hidden
                    style={{ position: 'absolute', top: -2, right: -6, width: 10, height: 10, borderRadius: 5, backgroundColor: colour.primary, borderWidth: 2, borderColor: colour.surface }}
                  />
                ) : null}
              </View>
              <Text style={{ fontSize: 12, fontFamily: font.semibold, color: tint }}>{label}</Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}
