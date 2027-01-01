import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { AISLES, checkIngredient, MEASURES, NAME_MAX, usualPack, type CatalogueItem, type NewIngredient, type Problem } from '@/domain';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font, inputFontSize } from '@/ui/tokens';

type Props = {
  value: NewIngredient;
  onChange: (v: NewIngredient) => void;
  onBack: () => void;
  /** False if it couldn't be saved. */
  onAdd: (item: CatalogueItem) => Promise<boolean>;
};

const label = { fontSize: 13, fontFamily: font.semibold } as const;

/** An ingredient of your own (agreed): its name, aisle, and how it's sold. */
export function NewIngredientForm({ value, onChange, onBack, onAdd }: Props) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = (v: Partial<NewIngredient>) => {
    setProblem(null);
    onChange({ ...value, ...v });
  };
  const input = (bad: boolean) => ({ minHeight: 48, borderRadius: 14, backgroundColor: colour.surface, paddingHorizontal: 14, fontSize: inputFontSize, fontFamily: font.body, color: colour.ink, borderWidth: bad ? 2 : 1, borderColor: bad ? colour.error : colour.checkboxBorder });
  const error = (field: Problem['field']) => (problem?.field === field ? <Text role="alert" style={{ fontSize: 13, color: colour.error, fontFamily: font.semibold }}>{problem.text}</Text> : null);
  const add = async () => {
    if (busy) return;
    const checked = checkIngredient(value);
    if ('problem' in checked) return setProblem(checked.problem);
    setBusy(true);
    setFailed(false);
    if (await onAdd(checked.item)) return;
    setBusy(false);
    setFailed(true);
  };
  const packLabel = value.unit === '' ? 'How many in a pack' : value.unit === 'g' ? 'Grams in a pack' : 'Millilitres in a pack';

  return (
    <View style={{ gap: 10 }}>
      <Text style={label}>Name</Text>
      <TextInput accessibilityLabel="Name" aria-invalid={problem?.field === 'name'} value={value.name} maxLength={NAME_MAX} onChangeText={(name) => change({ name })} style={input(problem?.field === 'name')} />
      {error('name')}
      <Text style={label}>Aisle</Text>
      <Chips label="Aisle" options={AISLES.map((a) => ({ id: a, label: a }))} value={value.aisle} onPick={(aisle) => change({ aisle })} />
      <Text style={label}>Measured in</Text>
      <Chips label="Measured in" options={MEASURES.map((m) => ({ id: m.unit, label: m.label }))} value={value.unit} onPick={(unit) => change({ unit, pack: usualPack(unit) })} />
      <Text style={label}>{packLabel}</Text>
      <TextInput accessibilityLabel={packLabel} aria-invalid={problem?.field === 'pack'} value={value.pack} onChangeText={(pack) => change({ pack })} inputMode="numeric" maxLength={5} style={input(problem?.field === 'pack')} />
      {error('pack')}
      {failed ? <Text role="alert" style={{ fontSize: 13, color: colour.error, fontFamily: font.semibold }}>That didn’t save. Check your connection and try again.</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <SheetButton kind="outline" label="Back" onPress={onBack} />
        </View>
        <View style={{ flex: 2 }}>
          <SheetButton label={busy ? 'Adding…' : 'Add ingredient'} disabled={busy} onPress={() => void add()} />
        </View>
      </View>
    </View>
  );
}

function Chips<T extends string>({ label: name, options, value, onPick }: { label: string; options: { id: T; label: string }[]; value: T; onPick: (v: T) => void }) {
  return (
    <View role="group" aria-label={name} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Tap key={o.id} pressed={on} onPress={() => onPick(o.id)} style={{ minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 14, backgroundColor: on ? colour.primary : colour.surface, borderWidth: 1, borderColor: on ? colour.primary : colour.outline }}>
            <Text style={{ fontSize: 15, fontFamily: font.semibold, color: on ? colour.surface : colour.ink }}>{o.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}
