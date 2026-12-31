import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { track } from '@/analytics';
import { mealIdeas, NO_MEAL, noRecipeMatchPicker, NOT_DECIDED, offerNoMeal, offerNotDecided, RATING_LABEL, type MealIdea, type PickerOption } from '@/domain';
import { usePlan } from '@/plan/store';
import { BottomSheet } from '@/ui/BottomSheet';
import { ChevronIcon } from '@/ui/icons';
import { SearchField } from '@/ui/SearchField';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { MoreIdeas } from './MoreIdeas';
import { useSuggestInput } from './useSuggestions';

/** How many "From your stock" shows before a search. */
const FROM_STOCK = 3;

const tone = { muted: { color: colour.muted }, good: { color: colour.successText, fontFamily: font.semibold } };

type Props = {
  visible: boolean;
  /** "Tuesday 22 Dec", or "Tonight · Thursday 17 Dec". */
  title: string;
  /** For "+ Add a new recipe for Tuesday". */
  dayName: string;
  /** The day's meal now: hidden from the list. */
  current: string | null;
  options(query: string): PickerOption[];
  /** "From your stock": recipes you can mostly make with what's at home, listed first. */
  suggested?(query: string): PickerOption[];
  /** Swaps this day's dinner with another day's. A day of a plan has it, with "Not decided yet" and suggestions; a day of the usual week doesn't. */
  onSwap?(): void;
  /** How many it's for, when the day has a dinner (agreed: moved here from the day's row). */
  people?: ReactNode;
  /** A recipe id, NO_MEAL or NOT_DECIDED. */
  onPick(meal: string): void;
  onAddNew(): void;
  /** "Find ideas online" (agreed, milestone 14), with what's typed in the search box as a wish. */
  onIdeas?(wish: string): void;
  onClose(): void;
};

/** "Find ideas online", or "Find “halloumi” ideas online" when something's typed. */
export function ideasLabel(query: string): string {
  const q = query.trim();
  return q ? `Find “${q}” ideas online` : 'Find ideas online';
}

/** The meal picker (spec 4.4): for a day of the plan week, or tonight in the current week. */
export function MealPickerSheet({ visible, title, dayName, current, options, suggested, onSwap, people, onPick, onAddNew, onIdeas, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [more, setMore] = useState(false);
  // The best few from stock (agreed); the rest are in All recipes.
  const matches = visible && suggested ? suggested(query) : [];
  const top = query.trim() ? matches : matches.slice(0, FROM_STOCK);
  const free = !!onSwap;
  const topIds = new Set(top.map((o) => o.id));
  const input = useSuggestInput();
  const usual = usePlan((s) => s.usual);
  // One like your usual week and one unlike it, a different pair each day.
  const pair = visible && suggested && !query.trim() && input ? mealIdeas(input, usual, input.today.d, new Set([...topIds, ...(current ? [current] : [])])) : null;
  const ideas: { kind: 'usual' | 'new'; option: PickerOption }[] = [];
  const idea = (kind: 'usual' | 'new', x: MealIdea | null, note: string) => x && ideas.push({ kind, option: { id: x.recipe.id, name: x.recipe.name, time: x.recipe.time, note, tone: 'good', rating: x.recipe.rating } });
  if (pair) {
    idea('usual', pair.usual, `Like ${pair.usual?.like}`);
    idea('new', pair.fresh, 'Something new');
  }
  for (const x of ideas) topIds.add(x.option.id);
  const list = visible ? options(query).filter((o) => !topIds.has(o.id)) : [];
  const done = (fn: () => void) => () => {
    setQuery('');
    setMore(false);
    fn();
  };
  const actions: { label: string; onPress: () => void }[] = [];
  if (onSwap && current && !query.trim()) actions.push({ label: 'Swap with another day', onPress: onSwap });
  if (offerNoMeal(current, query)) actions.push({ label: 'No meal needed', onPress: () => onPick(NO_MEAL) });
  if (free && offerNotDecided(current, query)) actions.push({ label: 'Not decided yet', onPress: () => onPick(NOT_DECIDED) });
  const row = (o: PickerOption, pick = () => onPick(o.id)) => (
    <Tap
      key={o.id}
      onPress={done(pick)}
      style={{ minHeight: 56, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontFamily: font.semibold }}>{o.name}</Text>
        {o.rating ? <Text style={{ fontSize: 13, fontFamily: font.semibold, color: o.rating === 'favourite' ? colour.successText : colour.muted }}>{RATING_LABEL[o.rating]}</Text> : null}
        {o.note === o.time ? null : <Text style={[{ fontSize: 13 }, tone[o.tone]]}>{o.note}</Text>}
      </View>
      <Text style={{ fontSize: 13, color: colour.muted }}>{o.time}</Text>
    </Tap>
  );

  if (visible && more && input) {
    return (
      <BottomSheet visible title={`Ideas for ${dayName}`} onClose={done(onClose)}>
        <MoreIdeas input={input} current={current} onPick={(id) => done(() => onPick(id))()} onIdeas={onIdeas ? (wish) => done(() => onIdeas(wish))() : undefined} onBack={() => setMore(false)} />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet visible={visible} title={title} onClose={done(onClose)}>
      <View style={{ gap: 10 }}>
        <SearchField value={query} onChange={setQuery} label="Search your recipes" placeholder="Search your recipes" />
        {people && !query.trim() ? people : null}
        {actions.length ? (
          <View role="group" aria-label="This day" style={{ flexDirection: 'row', gap: 8 }}>
            {actions.map((a) => (
              <Tap
                key={a.label}
                onPress={done(a.onPress)}
                style={{ flex: 1, minWidth: 0, minHeight: 56, borderRadius: 14, backgroundColor: colour.surface, paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 14, lineHeight: 18, textAlign: 'center', fontFamily: font.semibold }}>{a.label}</Text>
              </Tap>
            ))}
          </View>
        ) : null}
        {top.length ? (
          <>
            <Eyebrow size={12} role="heading" aria-level={3}>
              From your stock
            </Eyebrow>
            {top.map((o) => row(o))}
          </>
        ) : null}
        {ideas.length ? (
          <>
            <Eyebrow size={12} role="heading" aria-level={3}>
              Dinner ideas
            </Eyebrow>
            {ideas.map(({ kind, option }) =>
              row(option, () => {
                track('suggestion_added', { kind, from: 'picker' });
                onPick(option.id);
              }),
            )}
          </>
        ) : null}
        {suggested && !query.trim() ? (
          <Tap
            onPress={() => {
              setMore(true);
              track('ideas_opened');
            }}
            style={{ minHeight: 52, borderRadius: 14, backgroundColor: colour.surface, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}
          >
            <Text style={{ flex: 1, fontFamily: font.medium, color: colour.primary }}>More ideas</Text>
            <ChevronIcon size={16} color={colour.primary} />
          </Tap>
        ) : null}
        {list.length && (top.length || ideas.length || (free && !query.trim())) ? (
          <Eyebrow size={12} role="heading" aria-level={3}>
            All recipes
          </Eyebrow>
        ) : null}
        {list.map((o) => row(o))}
        {query.trim() && !list.length && !top.length ? <Text style={{ fontSize: 14, color: colour.muted, paddingVertical: 4, paddingHorizontal: 2 }}>{noRecipeMatchPicker(query)}</Text> : null}
        <Tap
          onPress={done(onAddNew)}
          style={{ minHeight: 52, borderRadius: 14, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: colour.primary, fontFamily: font.semibold }}>{`+ Add a new recipe for ${dayName}`}</Text>
        </Tap>
        {onIdeas ? (
          <Tap
            onPress={done(() => onIdeas(query.trim()))}
            style={{ minHeight: 52, borderRadius: 14, backgroundColor: colour.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 }}
          >
            <Text style={{ fontFamily: font.semibold, textAlign: 'center' }}>{ideasLabel(query)}</Text>
          </Tap>
        ) : null}
      </View>
    </BottomSheet>
  );
}
