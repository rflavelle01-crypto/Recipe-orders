import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Share, View } from 'react-native';

import { track } from '@/analytics';
import { formatLong, todayIn } from '@/domain/dates';
import { INVITE_ERRORS, inviteUrl } from '@/household/invite';
import { type Invite, useHousehold } from '@/household/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Text } from '@/ui/Text';
import { showToast } from '@/ui/toast';
import { colour, font } from '@/ui/tokens';

const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

export function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { getInvite, resetInvite } = useHousehold();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState('');

  const fetchInvite = useCallback(async () => {
    const res = await getInvite();
    if (res.ok) {
      setInvite(res.value);
      setError('');
    } else setError(INVITE_ERRORS[res.code] ?? 'We couldn’t make a link. Check your connection and try again.');
  }, [getInvite]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getInvite().then((res) => {
      if (!live) return;
      if (res.ok) {
        setInvite(res.value);
        setError('');
      } else setError(INVITE_ERRORS[res.code] ?? 'We couldn’t make a link. Check your connection and try again.');
    });
    return () => {
      live = false;
    };
  }, [visible, getInvite]);

  const url = invite ? inviteUrl(invite.token) : '';
  const expires = invite ? formatLong(todayIn(undefined, new Date(invite.expiresAt))) : '';

  async function copy() {
    await Clipboard.setStringAsync(url);
    track('invite_link_copied', { method: 'copy' });
    showToast('Link copied');
  }
  async function share() {
    try {
      const res = await Share.share({ message: `Join my meal planner: ${url}` });
      if (res.action !== Share.dismissedAction) track('invite_link_copied', { method: 'share' });
    } catch {
      // Cancelled.
    }
  }
  async function reset() {
    const res = await resetInvite();
    if (!res.ok) return setError('We couldn’t make a new link. Try again.');
    setInvite(res.value);
    track('invite_link_reset');
    showToast('New link made. The old one no longer works.');
  }

  return (
    <BottomSheet visible={visible} title="Invite to your planner" onClose={onClose}>
      <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>
        Send this link to the one person you want to plan with. They’ll see and change the same recipes, plans and shopping list.
      </Text>
      {error ? (
        <View style={{ gap: 10 }}>
          <Text role="alert" style={{ color: colour.error, fontFamily: font.semibold, fontSize: 14 }}>{error}</Text>
          <SheetButton label="Try again" onPress={fetchInvite} />
        </View>
      ) : !invite ? (
        <Text role="status" style={{ fontSize: 14, color: colour.muted }}>Making your link…</Text>
      ) : (
        <>
          <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 12, padding: 12, gap: 4 }}>
            <Text nativeID="invite-link-label" style={{ fontSize: 12, fontFamily: font.semibold, color: colour.muted }}>Invite link</Text>
            <Text selectable aria-labelledby="invite-link-label" style={{ fontSize: 14 }}>{url}</Text>
          </View>
          <Text style={{ fontSize: 13, color: colour.muted }}>{`The link works once and expires on ${expires}.`}</Text>
          <SheetButton label="Copy link" onPress={copy} />
          {canShare ? <SheetButton label="Share link" kind="outline" onPress={share} /> : null}
          <SheetButton label="Reset link" kind="text" onPress={reset} />
        </>
      )}
    </BottomSheet>
  );
}
