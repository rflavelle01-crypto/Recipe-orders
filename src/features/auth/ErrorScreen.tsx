import { useSession } from '@/auth/session';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colour } from '@/ui/tokens';

export function ErrorScreen() {
  const error = useSession((s) => s.error);
  return (
    <Screen
      header={<Header eyebrow="Meal planner" title="Something went wrong" />}
      actionBar={<ActionBar primary={{ label: 'Try again', onPress: () => { useSession.setState({ status: 'loading' }); useSession.getState().start(); } }} />}
    >
      <Text role="alert" style={{ color: colour.muted, lineHeight: 21 }}>{error}</Text>
    </Screen>
  );
}
