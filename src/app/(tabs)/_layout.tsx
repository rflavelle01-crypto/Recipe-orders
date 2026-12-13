import { usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';

import { track } from '@/analytics';
import { useSession } from '@/auth/session';
import { ConsentBanner } from '@/features/consent/ConsentBanner';
import { useDraftDirty } from '@/recipes/store';
import { TabBar, TABS, type TabDots } from '@/ui/TabBar';
import { colour } from '@/ui/tokens';

export default function TabsLayout() {
  const pathname = usePathname();
  const route = pathname === '/' ? 'index' : pathname.split('/')[1] ?? '';
  // Dots: a recipe with unsaved changes (the Plan dot arrives in milestone 4).
  const draftDirty = useDraftDirty();
  const dots: TabDots = draftDirty ? { recipes: 'has unsaved changes' } : {};

  const householdId = useSession((s) => s.householdId);
  useEffect(() => {
    if (!householdId) void useSession.getState().refreshHousehold();
  }, [householdId]);

  useEffect(() => {
    const tab = TABS.find((t) => t.route === route);
    if (tab) track('tab_viewed', { tab: tab.id });
  }, [route]);

  return (
    <>
      <Tabs
        tabBar={(props) => <TabBar {...props} dots={dots} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colour.background } }}
      >
        {TABS.map((t) => (
          <Tabs.Screen key={t.route} name={t.route} options={{ title: t.label }} />
        ))}
      </Tabs>
      <ConsentBanner />
    </>
  );
}
