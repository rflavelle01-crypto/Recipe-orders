import { useConnection } from '@/data/offline';

import { Text } from './Text';
import { colour } from './tokens';

export const OFFLINE_NOTE = 'No signal. You’re seeing what’s saved on this phone. Shop ticks are sent when you’re back online.';

/** Shown at the top of every tab while the app can't reach the server. */
export function OfflineNote() {
  const offline = useConnection((s) => s.offline);
  if (!offline) return null;
  return (
    <Text role="status" aria-live="polite" style={{ backgroundColor: colour.infoTint, color: colour.infoText, borderRadius: 14, overflow: 'hidden', paddingVertical: 10, paddingHorizontal: 14, fontSize: 14, lineHeight: 20, marginBottom: 12 }}>
      {OFFLINE_NOTE}
    </Text>
  );
}
