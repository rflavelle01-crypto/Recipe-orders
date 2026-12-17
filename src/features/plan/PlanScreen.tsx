import { addDays, formatShort, mondayOf, todayIn } from '@/domain/dates';
import { Header } from '@/ui/Header';
import { Placeholder } from '@/ui/Placeholder';
import { Screen } from '@/ui/Screen';

// Shell only: the real screen arrives in milestone 4.
export function PlanScreen() {
  return (
    <Screen header={<Header eyebrow={`Planning ${formatShort(addDays(mondayOf(todayIn()), 7))} · step 1 of 4`} title="What's at home?" />}>
      <Placeholder milestone={4} />
    </Screen>
  );
}
