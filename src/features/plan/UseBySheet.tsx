import { useState } from 'react';
import { View } from 'react-native';

import { usePlan } from '@/plan/store';
import { useRecipes } from '@/recipes/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { DateChips, dateLabel } from './DateChips';

/** After a shop (agreed): use-by dates for the fresh food left over. Optional, so Skip is always there. */
export function UseBySheet() {
  const asked = usePlan((s) => s.askUseBy);
  const stock = usePlan((s) => s.week?.stock);
  const cat = useRecipes((s) => s.cat);
  const { closeUseBy, setUseBy } = usePlan();
  const [open, setOpen] = useState<string | null>(null);
  const items = asked.flatMap((k) => stock?.find((s) => s.k === k) ?? []);
  const any = items.some((i) => i.useBy);
  return (
    <BottomSheet visible={items.length > 0} title="Add use-by dates?" onClose={closeUseBy}>
      <View style={{ gap: 12 }}>
        <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>Fresh food left over after your dinners.</Text>
        <View role="list" style={{ gap: 8 }}>
          {items.map((i) => {
            const label = cat[i.k]?.label ?? i.k;
            const on = open === i.k;
            return (
              <View role="listitem" key={i.k} style={{ gap: 10 }}>
                <Tap
                  aria-expanded={on}
                  onPress={() => setOpen(on ? null : i.k)}
                  style={{ minHeight: 52, borderRadius: 14, backgroundColor: colour.surface, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Text style={{ flex: 1, fontFamily: font.medium }}>{label}</Text>
                  <Text style={{ fontSize: 14, fontFamily: font.medium, color: i.useBy ? colour.ink : colour.primary }}>{i.useBy ? dateLabel(i.useBy) : 'Add date'}</Text>
                </Tap>
                {on ? (
                  <DateChips
                    label={label}
                    value={i.useBy ?? null}
                    onPick={(iso) => {
                      setUseBy(i.k, iso);
                      setOpen(null);
                    }}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
        <SheetButton kind={any ? undefined : 'outline'} label={any ? 'Done' : 'Skip'} onPress={closeUseBy} />
      </View>
    </BottomSheet>
  );
}
