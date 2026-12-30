import { useState } from 'react';
import { View } from 'react-native';

import { NO_MEAL, noRecipeMatchPicker, NOT_DECIDED, offerNoMeal, offerNotDecided, type PickerOption } from '@/domain';
import { BottomSheet } from '@/ui/BottomSheet';
import { BagIcon, ChevronIcon } from '@/ui/icons';
import { SearchField } from '@/ui/SearchField';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { SuggestedMeals } from './SuggestedMeals';

const BAG = colour.amberText;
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
export function MealPickerSheet({ visible, title, dayName, current, options, suggested, onSwap, onPick, onAddNew, onIdeas, onClose }: Props) {
  const [query, setQuery] = useState('');
  const top = visible && suggested ? suggested(query) : [];
  const free = !!onSwap;
  const topIds = new Set(top.map((o) => o.id));
  const list = visible ? options(query).filter((o) => !topIds.has(o.id)) : [];
  const done = (fn: () => void) => () => {
    setQuery('');
    fn();
  };
  const row = (o: PickerOption) => (
    <Tap
      key={o.id}
      onPress={done(() => onPick(o.id))}
      style={{ minHeight: 56, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontFamily: font.semibold }}>{o.name}</Text>
        <Text style={[{ fontSize: 12 }, tone[o.tone]]}>{o.note}</Text>
      </View>
      <Text style={{ fontSize: 13, color: colour.muted }}>{o.time}</Text>
    </Tap>
  );

  return (
    <BottomSheet visible={visible} title={title} onClose={done(onClose)}>
      <View style={{ gap: 10 }}>
        <SearchField value={query} onChange={setQuery} label="Search your recipes" placeholder="Search your recipes" />
        {onSwap && current && !query.trim() ? (
          <Tap
            onPress={done(onSwap)}
            style={{ minHeight: 56, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <Text style={{ flex: 1, fontFamily: font.semibold }}>Swap with another day</Text>
            <ChevronIcon size={16} color={colour.muted} />
          </Tap>
        ) : null}
        {offerNoMeal(current, query) ? (
          <Tap
            onPress={done(() => onPick(NO_MEAL))}
            style={{ minHeight: 56, backgroundColor: colour.amberTint, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <BagIcon color={BAG} />
            <Text style={{ flex: 1, fontFamily: font.semibold }}>No meal needed</Text>
            <Text style={{ fontSize: 12, color: BAG }}>eating out, away…</Text>
          </Tap>
        ) : null}
        {free && offerNotDecided(current, query) ? (
          <Tap
            onPress={done(() => onPick(NOT_DECIDED))}
            style={{ minHeight: 56, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <Text style={{ flex: 1, fontFamily: font.semibold }}>Not decided yet</Text>
            <Text style={{ fontSize: 12, color: colour.muted }}>clears this day</Text>
          </Tap>
        ) : null}
        {top.length ? (
          <>
            <Eyebrow size={12} role="heading" aria-level={3}>
              From your stock
            </Eyebrow>
            {top.map(row)}
          </>
        ) : null}
        {visible && free && !query.trim() ? <SuggestedMeals not={new Set([...topIds, ...(current ? [current] : [])])} onPick={(id) => done(() => onPick(id))()} onIdeas={onIdeas ? (wish) => done(() => onIdeas(wish))() : undefined} /> : null}
        {list.length && (top.length || (free && !query.trim())) ? (
          <Eyebrow size={12} role="heading" aria-level={3}>
            All recipes
          </Eyebrow>
        ) : null}
        {list.map(row)}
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
