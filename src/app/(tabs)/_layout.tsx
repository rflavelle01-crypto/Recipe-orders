import { usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';

import { track } from '@/analytics';
import { useSession } from '@/auth/session';
import { ConsentBanner } from '@/features/consent/ConsentBanner';
import { planDotNote } from '@/domain';
import { useCurrent } from '@/current/store';
import { TonightPicker } from '@/features/current/TonightPicker';
import { usePlan } from '@/plan/store';
import { useDraftDirty, useRecipes } from '@/recipes/store';
import { TabBar, TABS, type TabDots } from '@/ui/TabBar';
import { colour } from '@/ui/tokens';

export default function TabsLayout() {
  const pathname = usePathname();
  const route = pathname === '/' ? 'index' : pathname.split('/')[1] ?? '';
  // Dots: the plan past the stock take, and a recipe with unsaved changes.
  const draftDirty = useDraftDirty();
  const planNote = usePlan((s) => (s.week ? planDotNote(s.week.step) : null));
  const dots: TabDots = {};
  if (planNote) dots.plan = planNote;
  if (draftDirty) dots.recipes = 'has unsaved changes';

  const householdId = useSession((s) => s.householdId);
  useEffect(() => {
    if (!householdId) void useSession.getState().refreshHousehold();
  }, [householdId]);

  // The plan and this week load with the app, so its tab dot and the recipe week tags show straight away.
  // Joining another household starts both stores again.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!householdId) return;
    if (loadedFor.current && loadedFor.current !== householdId) {
      useRecipes.getState().reset();
      usePlan.getState().reset();
      useCurrent.getState().reset();
    }
    loadedFor.current = householdId;
    void usePlan.getState().load();
    void useCurrent.getState().load();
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
      {/* Tonight's meal picker opens from Home and from Tonight. */}
      <TonightPicker />
      <ConsentBanner />
    </>
  );
}
