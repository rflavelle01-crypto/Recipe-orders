import { usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';

import { track } from '@/analytics';
import { useSession } from '@/auth/session';
import { ConsentBanner } from '@/features/consent/ConsentBanner';
import { TabBar, TABS, type TabDots } from '@/ui/TabBar';
import { colour } from '@/ui/tokens';

export default function TabsLayout() {
  const pathname = usePathname();
  const route = pathname === '/' ? 'index' : pathname.split('/')[1] ?? '';
  // Dots come from the plan and recipe-draft stores (milestones 3 and 4).
  const dots: TabDots = {};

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
