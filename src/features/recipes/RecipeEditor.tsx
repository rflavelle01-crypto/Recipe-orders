import { TextInput, View } from 'react-native';

import { useDraftDirty, useRecipes } from '@/recipes/store';
import { baseLabel, draftName, editorEyebrow, formatQty, ingredientCount, unmatchedLine } from '@/domain';
import { ActionBar } from '@/ui/ActionBar';
import { Header } from '@/ui/Header';
import { DownIcon, PlusIcon, TrashIcon, UpIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font, inputFontSize, minTarget } from '@/ui/tokens';

const roundButton = { width: minTarget, height: minTarget, borderRadius: 22, borderWidth: 1, borderColor: colour.iconButtonBorder, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' } as const;
const iconButton = { width: minTarget, height: minTarget, borderRadius: 22, alignItems: 'center', justifyContent: 'center' } as const;

export function RecipeEditor() {
  const s = useRecipes();
  const dirty = useDraftDirty();
  const d = s.draft!;
  const isNew = !d.id;

  return (
    <Screen
      header={<Header eyebrow={editorEyebrow(isNew, dirty)} title={draftName(d)} back={{ label: 'Back to recipes', onPress: s.back }} />}
      actionBar={
        <ActionBar
          primary={dirty ? { label: 'Save recipe', onPress: () => void s.save(), dark: true, noArrow: true, disabled: s.saving } : { label: 'No changes', disabled: true, noArrow: true }}
          secondary={dirty ? { label: 'Discard', onPress: s.discard } : undefined}
        />
      }
    >
      <View style={{ gap: 14 }}>
        {s.note ? (
          <View role="status" style={{ backgroundColor: colour.amberTint, borderWidth: 1, borderColor: colour.amberBorder, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, gap: 6 }}>
            <Text style={{ color: colour.amberText, fontSize: 14, lineHeight: 20 }}>{s.note}</Text>
            {s.unmatched.length ? <Text style={{ color: colour.amberText, fontSize: 14, lineHeight: 20 }}>{unmatchedLine(s.unmatched)}</Text> : null}
          </View>
        ) : null}

        <View style={{ gap: 6 }}>
          <Text nativeID="recipe-name-label" style={{ fontSize: 13, fontFamily: font.semibold }}>Recipe name</Text>
          <TextInput
            accessibilityLabel="Recipe name"
            aria-labelledby="recipe-name-label"
            aria-invalid={!!s.nameErr}
            aria-describedby="name-err"
            value={d.name}
            onChangeText={s.setName}
            placeholder="e.g. Nan's beef stew"
            placeholderTextColor={colour.muted}
            style={{ minHeight: 48, borderRadius: 14, backgroundColor: colour.surface, paddingHorizontal: 14, fontSize: 16, fontFamily: font.body, color: colour.ink, borderWidth: s.nameErr ? 2 : 1, borderColor: s.nameErr ? colour.error : colour.checkboxBorder }}
          />
          <Text nativeID="name-err" role={s.nameErr ? 'alert' : undefined} style={{ fontSize: 13, fontFamily: font.semibold, color: colour.error }}>{s.nameErr}</Text>
        </View>

        <View style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 14, paddingVertical: 6, paddingRight: 6, paddingLeft: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: font.semibold }}>Recipe makes</Text>
            <Text style={{ fontSize: 13, color: colour.muted }}>{"We scale it to who's eating each night"}</Text>
          </View>
          <Stepper value={d.base} label={baseLabel(d.base)} lessLabel="Fewer servings" moreLabel="More servings" onLess={() => s.stepBase(-1)} onMore={() => s.stepBase(1)} />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Eyebrow size={13} role="heading" aria-level={2}>Ingredients</Eyebrow>
          <Text style={{ fontSize: 12, color: colour.muted }}>{ingredientCount(d)}</Text>
        </View>
        {!d.ings.length ? (
          <Text style={{ fontSize: 14, color: colour.muted, backgroundColor: colour.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: '#A9AFA9', borderRadius: 14, padding: 14 }}>
            No ingredients yet. Add them so they land on your shopping list.
          </Text>
        ) : (
          <View role="list" style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, overflow: 'hidden' }}>
            {d.ings.map((ing, i) => {
              const c = s.cat[ing.k];
              const name = c?.label ?? 'Unknown ingredient';
              return (
                <View role="listitem" key={ing.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingLeft: 12, paddingRight: 6, borderBottomWidth: 1, borderBottomColor: colour.divider }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ fontFamily: font.medium }}>{name}</Text>
                    <Text style={{ fontSize: 13, color: colour.muted }}>{formatQty(ing.q, c?.unit ?? '')}</Text>
                  </View>
                  <Tap accessibilityLabel={`Less ${name}`} onPress={() => s.stepIngredient(i, -1)} style={roundButton}><Text style={{ fontSize: 18 }}>−</Text></Tap>
                  <Tap accessibilityLabel={`More ${name}`} onPress={() => s.stepIngredient(i, 1)} style={roundButton}><Text style={{ fontSize: 18 }}>+</Text></Tap>
                  <Tap accessibilityLabel={`Remove ${name}`} onPress={() => s.removeIngredient(i)} style={iconButton}><TrashIcon color={colour.muted} /></Tap>
                </View>
              );
            })}
          </View>
        )}
        <Tap onPress={s.openIngredients} style={{ minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colour.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colour.primary, fontFamily: font.semibold }}>+ Add ingredient</Text>
        </Tap>

        <MethodSteps />
      </View>
    </Screen>
  );
}

/** Method steps: the one agreed addition beyond the prototype (spec 4.5), in the ingredients' style. */
function MethodSteps() {
  const s = useRecipes();
  const steps = s.draft!.steps;
  return (
    <View style={{ gap: 14, marginTop: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Eyebrow size={13} role="heading" aria-level={2}>Method</Eyebrow>
        <Text style={{ fontSize: 12, color: colour.muted }}>{steps.length === 1 ? '1 step' : `${steps.length} steps`}</Text>
      </View>
      {steps.length ? (
        <View role="list" style={{ backgroundColor: colour.surface, borderWidth: 1, borderColor: colour.border, borderRadius: 16, overflow: 'hidden' }}>
          {steps.map((text, i) => (
            <View role="listitem" key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4, paddingVertical: 8, paddingLeft: 12, paddingRight: 6, borderBottomWidth: 1, borderBottomColor: colour.divider }}>
              <Text aria-hidden style={{ fontFamily: font.semibold, color: colour.muted, paddingTop: 12, minWidth: 18 }}>{i + 1}</Text>
              <TextInput
                accessibilityLabel={`Step ${i + 1}`}
                value={text}
                onChangeText={(t) => s.editStep(i, t)}
                multiline
                placeholder="Describe this step"
                placeholderTextColor={colour.muted}
                style={{ flex: 1, minHeight: minTarget, fontSize: inputFontSize, fontFamily: font.body, color: colour.ink, paddingVertical: 10, paddingHorizontal: 4 }}
              />
              <Tap accessibilityLabel={`Move step ${i + 1} up`} disabled={i === 0} onPress={() => s.moveStep(i, -1)} style={[iconButton, { opacity: i === 0 ? 0.35 : 1 }]}><UpIcon color={colour.ink} /></Tap>
              <Tap accessibilityLabel={`Move step ${i + 1} down`} disabled={i === steps.length - 1} onPress={() => s.moveStep(i, 1)} style={[iconButton, { opacity: i === steps.length - 1 ? 0.35 : 1 }]}><DownIcon color={colour.ink} /></Tap>
              <Tap accessibilityLabel={`Remove step ${i + 1}`} onPress={() => s.removeStep(i)} style={iconButton}><TrashIcon color={colour.muted} /></Tap>
            </View>
          ))}
        </View>
      ) : null}
      <Tap onPress={s.addStep} style={{ minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colour.primary, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
        <PlusIcon color={colour.primary} />
        <Text style={{ color: colour.primary, fontFamily: font.semibold }}>Add step</Text>
      </Tap>
    </View>
  );
}
