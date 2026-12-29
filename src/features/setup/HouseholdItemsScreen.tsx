import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import type { Regular } from '@/domain';
import { usePlan } from '@/plan/store';
import { ActionBar } from '@/ui/ActionBar';
import { BottomSheet } from '@/ui/BottomSheet';
import { Header } from '@/ui/Header';
import { ChevronIcon, TickIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { showToast } from '@/ui/toast';
import { colour, font } from '@/ui/tokens';
import { useOnFocus } from '@/ui/useOnFocus';

type Editing = Omit<Regular, 'k'> & { k?: string };

const field = { minHeight: 48, borderRadius: 14, backgroundColor: colour.surface, paddingHorizontal: 14, fontSize: 16, fontFamily: font.body, color: colour.ink, borderWidth: 1, borderColor: colour.checkboxBorder };

/**
 * My setup → Household items (agreed, milestone 12): the everyday things on the shop. Add your
 * own, set how much, and choose which go on every shop (you can still change them on the list).
 */
export function HouseholdItemsScreen() {
  const regulars = usePlan((s) => s.regulars);
  const [editing, setEditing] = useState<Editing | null>(null);
  useOnFocus(() => void usePlan.getState().load());

  return (
    <>
      <Screen
        header={<Header eyebrow="My setup" title="Household items" back={{ label: 'Back to My setup', onPress: () => router.navigate('/setup') }} />}
        actionBar={<ActionBar primary={{ label: 'Add an item', onPress: () => setEditing({ label: '', packLabel: '', on: true }) }} />}
      >
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, color: colour.muted, lineHeight: 20 }}>Ticked items go on every shop. Tap one to change it.</Text>
          <View role="list" style={{ backgroundColor: colour.surface, borderRadius: 16, overflow: 'hidden' }}>
            {regulars.map((r, i) => (
              <View role="listitem" key={r.k} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: colour.divider }}>
                <Tap
                  checked={r.on}
                  accessibilityLabel={`${r.label}: on every shop`}
                  onPress={() => void usePlan.getState().saveRegular({ ...r, on: !r.on })}
                  style={{ width: 56, minHeight: 56, alignItems: 'center', justifyContent: 'center' }}
                >
                  <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: r.on ? colour.success : colour.checkboxBorder, backgroundColor: r.on ? colour.success : colour.surface, alignItems: 'center', justifyContent: 'center' }}>
                    {r.on ? <TickIcon color={colour.surface} /> : null}
                  </View>
                </Tap>
                <Tap accessibilityLabel={`${r.label}, ${r.packLabel}. Change`} onPress={() => setEditing({ ...r })} style={{ flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 12 }}>
                  <Text style={{ flex: 1, minWidth: 0, fontFamily: font.medium }}>{r.label}</Text>
                  <Text style={{ fontSize: 13, color: colour.muted }}>{r.packLabel}</Text>
                  <ChevronIcon size={16} color={colour.muted} />
                </Tap>
              </View>
            ))}
          </View>
        </View>
      </Screen>
      <ItemSheet editing={editing} onClose={() => setEditing(null)} onChange={setEditing} />
    </>
  );
}

function ItemSheet({ editing, onClose, onChange }: { editing: Editing | null; onClose: () => void; onChange: (e: Editing) => void }) {
  const [busy, setBusy] = useState(false);
  const e = editing;
  const isNew = !e?.k;
  const valid = !!e && e.label.trim().length > 0 && e.packLabel.trim().length > 0;

  /** Closing keeps the changes to an item you already have (milestone 17). A new one waits for Add. */
  function close() {
    const was = e?.k ? usePlan.getState().regulars.find((r) => r.k === e.k) : undefined;
    if (e && was && (was.label !== e.label.trim() || was.packLabel !== e.packLabel.trim() || was.on !== e.on)) {
      if (valid) void usePlan.getState().saveRegular({ ...e, label: e.label.trim(), packLabel: e.packLabel.trim() });
      else showToast(`${was.label} not changed. It needs a name and how much.`);
    }
    onClose();
  }
  async function add() {
    if (!e || !valid) return;
    setBusy(true);
    const ok = await usePlan.getState().saveRegular(e);
    setBusy(false);
    if (ok) {
      showToast(`${e.label.trim()} added`);
      onClose();
    }
  }
  async function remove() {
    if (!e?.k) return;
    setBusy(true);
    const ok = await usePlan.getState().deleteRegular(e.k);
    setBusy(false);
    if (ok) {
      showToast(`${e.label} removed`);
      onClose();
    }
  }

  return (
    <BottomSheet visible={!!e} title={isNew ? 'Add a household item' : 'Change household item'} onClose={close}>
      {e ? (
        <View style={{ gap: 12 }}>
          <View style={{ gap: 6 }}>
            <Text nativeID="item-name" style={{ fontFamily: font.semibold }}>Name</Text>
            <TextInput accessibilityLabel="Name" aria-labelledby="item-name" value={e.label} onChangeText={(label) => onChange({ ...e, label })} placeholder="e.g. Coffee" placeholderTextColor={colour.muted} style={field} />
          </View>
          <View style={{ gap: 6 }}>
            <Text nativeID="item-qty" style={{ fontFamily: font.semibold }}>How much</Text>
            <TextInput accessibilityLabel="How much" aria-labelledby="item-qty" value={e.packLabel} onChangeText={(packLabel) => onChange({ ...e, packLabel })} placeholder="e.g. 1 jar, 4 pints" placeholderTextColor={colour.muted} style={field} />
          </View>
          <Tap checked={e.on} onPress={() => onChange({ ...e, on: !e.on })} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: e.on ? colour.success : colour.checkboxBorder, backgroundColor: e.on ? colour.success : colour.surface, alignItems: 'center', justifyContent: 'center' }}>
              {e.on ? <TickIcon color={colour.surface} /> : null}
            </View>
            <Text style={{ flex: 1, fontFamily: font.medium }}>On every shop</Text>
          </Tap>
          {isNew ? <SheetButton label="Add" disabled={!valid || busy} onPress={() => void add()} /> : null}
          {isNew ? null : <SheetButton kind="danger" label="Remove" disabled={busy} onPress={() => void remove()} />}
        </View>
      ) : null}
    </BottomSheet>
  );
}
