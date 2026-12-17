import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import { useHousehold } from '@/household/store';
import { ChevronIcon, PeopleIcon } from '@/ui/icons';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { InviteSheet } from './InviteSheet';
import { MembersSheet } from './MembersSheet';

/** Home: share the planner with one other person, or see who you share it with. */
export function HouseholdSection() {
  const { members, loaded, load } = useHousehold();
  const [sheet, setSheet] = useState<'invite' | 'members' | null>(null);

  useEffect(() => {
    void load();
  }, [load]);

  if (!loaded) return null;
  const other = members.find((m) => !m.isYou);
  const title = other ? `Shared with ${other.email}` : 'Invite someone to plan with you';
  const sub = other ? '2 people share this planner' : 'Share this planner with one other person';

  return (
    <View role="region" aria-labelledby="h-household" style={{ gap: 10 }}>
      <Eyebrow size={13} nativeID="h-household" role="heading" aria-level={2}>Household</Eyebrow>
      <Tap
        onPress={() => {
          if (other) setSheet('members');
          else {
            track('invite_opened');
            setSheet('invite');
          }
        }}
        style={{ minHeight: 64, backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View aria-hidden style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colour.background, alignItems: 'center', justifyContent: 'center' }}>
          <PeopleIcon color={colour.ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontFamily: font.semibold }}>{title}</Text>
          <Text style={{ fontSize: 13, color: colour.muted }}>{sub}</Text>
        </View>
        <ChevronIcon color={colour.muted} />
      </Tap>
      <InviteSheet visible={sheet === 'invite'} onClose={() => setSheet(null)} />
      <MembersSheet visible={sheet === 'members'} onClose={() => setSheet(null)} />
    </View>
  );
}
