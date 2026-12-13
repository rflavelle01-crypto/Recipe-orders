import { useState } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import { type Member, useHousehold } from '@/household/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { showToast } from '@/ui/toast';
import { colour, font } from '@/ui/tokens';

const roleLabel = (m: Member) => (m.isYou ? (m.role === 'owner' ? 'You · Owner' : 'You') : m.role === 'owner' ? 'Owner' : 'Joined by link');

export function MembersSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { members, remove, leave } = useHousehold();
  const [confirm, setConfirm] = useState<'remove' | 'leave' | null>(null);
  const [error, setError] = useState('');
  const me = members.find((m) => m.isYou);
  const other = members.find((m) => !m.isYou);
  const close = () => {
    setConfirm(null);
    setError('');
    onClose();
  };

  async function doRemove() {
    if (!other) return;
    const res = await remove(other.userId);
    if (!res.ok) return setError('We couldn’t remove them. Try again.');
    track('member_removed');
    close();
    showToast(`${other.email} can no longer see this planner`);
  }
  async function doLeave() {
    const res = await leave();
    if (!res.ok) return setError('We couldn’t take you out of the planner. Try again.');
    track('member_left');
    close();
    showToast('You’ve left the shared planner');
  }

  const title = confirm === 'remove' ? `Remove ${other?.email ?? 'them'}?` : confirm === 'leave' ? 'Leave this planner?' : 'Shared planner';

  return (
    <BottomSheet visible={visible} title={title} onClose={close}>
      {confirm === 'remove' ? (
        <>
          <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>They’ll lose access to this planner straight away. You can invite someone again afterwards.</Text>
          {error ? <Text role="alert" style={{ color: colour.error, fontFamily: font.semibold, fontSize: 14 }}>{error}</Text> : null}
          <SheetButton label="Remove" kind="danger" onPress={doRemove} />
          <SheetButton label="Keep sharing" kind="text" onPress={() => setConfirm(null)} />
        </>
      ) : confirm === 'leave' ? (
        <>
          <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>You’ll stop seeing these plans and recipes, and start again with a planner of your own.</Text>
          {error ? <Text role="alert" style={{ color: colour.error, fontFamily: font.semibold, fontSize: 14 }}>{error}</Text> : null}
          <SheetButton label="Leave planner" kind="danger" onPress={doLeave} />
          <SheetButton label="Stay" kind="text" onPress={() => setConfirm(null)} />
        </>
      ) : (
        <>
          <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16 }}>
            {members.map((m, i) => (
              <View key={m.userId} style={{ minHeight: 56, paddingVertical: 8, paddingHorizontal: 14, justifyContent: 'center', gap: 2, borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider }}>
                <Text numberOfLines={1} style={{ fontFamily: font.medium }}>{m.email}</Text>
                <Text style={{ fontSize: 12, color: colour.muted }}>{roleLabel(m)}</Text>
              </View>
            ))}
          </View>
          <Text style={{ fontSize: 13, color: colour.muted }}>Two people can share a planner.</Text>
          {me?.role === 'owner' && other ? <SheetButton label="Remove from planner" accessibilityLabel={`Remove ${other.email}`} kind="danger" onPress={() => setConfirm('remove')} /> : null}
          {me?.role === 'member' ? <SheetButton label="Leave planner" kind="danger" onPress={() => setConfirm('leave')} /> : null}
        </>
      )}
    </BottomSheet>
  );
}
