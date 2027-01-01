import { usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';

import { track } from '@/analytics';
import { useSession } from '@/auth/session';
import { ConsentBanner } from '@/features/consent/ConsentBanner';
import { planDotNote } from '@/domain';
import { useCurrent } from '@/current/store';
import { TonightPicker } from '@/features/current/TonightPicker';
import { useShopNeeds } from '@/features/current/useCurrentView';
import { UseBySheet } from '@/features/plan/UseBySheet';
import { MoveSheet } from '@/features/shared/MoveSheet';
import { SuggestSheet } from '@/features/shared/SuggestSheet';
import { IdeasSheet } from '@/features/shared/IdeasSheet';
import { useIdeas } from '@/ideas/store';
import { useSoon } from '@/soon/store';
import { useCalendar } from '@/plan/calendar';
import { useMove } from '@/plan/move';
import { usePlan } from '@/plan/store';
import { useDraftDirty, useRecipes } from '@/recipes/store';
import { useSuggest } from '@/suggest/store';
import { PARENT_TAB, TabBar, TABS, type TabDots } from '@/ui/TabBar';
import { useToast } from '@/ui/toast';
import { colour } from '@/ui/tokens';

export default function TabsLayout() {
  const pathname = usePathname();
  const route = pathname === '/' ? 'index' : (pathname.split('/')[1] ?? '');
  // Dots: a shopping list on the go, and a recipe with unsaved changes.
  const draftDirty = useDraftDirty();
  // The Shop tab's dot: a list is made and the plan isn't finished.
  const planNote = usePlan((s) => (s.week && s.week.stepMax >= 2 ? planDotNote(s.week.step) : null));
  const dots: TabDots = {};
  const toGet = useShopNeeds().needs.some((t) => !t.on);
  if (planNote) dots.shop = planNote;
  else if (toGet) dots.shop = 'items to buy';
  if (draftDirty) dots.setup = 'a recipe has unsaved changes';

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
      useCalendar.getState().reset();
      useIdeas.getState().reset();
      useSoon.getState().reset();
      useSuggest.getState().close();
      useMove.getState().close();
    }
    loadedFor.current = householdId;
    void usePlan.getState().load();
    void useCurrent.getState().load();
  }, [householdId]);

  useEffect(() => {
    const tab = TABS.find((t) => t.route === route);
    if (tab) track('tab_viewed', { tab: tab.id });
    useToast.getState().left();
  }, [route]);

  return (
    <>
      <Tabs
        tabBar={(props) => <TabBar {...props} dots={dots} onTab={() => {
              usePlan.getState().setGuided(false);
              useCalendar.getState().show(null);
            }} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colour.background } }}
      >
        {TABS.map((t) => (
          <Tabs.Screen key={t.route} name={t.route} options={{ title: t.label }} />
        ))}
        {/* Reached from Home and My setup; no tab of their own. */}
        {Object.keys(PARENT_TAB).map((r) => (
          <Tabs.Screen key={r} name={r} />
        ))}
      </Tabs>
      {/* Tonight's meal picker opens from Home and from Tonight. */}
      <TonightPicker />
      <IdeasSheet />
      <SuggestSheet />
      <MoveSheet />
      <UseBySheet />
      <ConsentBanner />
    </>
  );
}
