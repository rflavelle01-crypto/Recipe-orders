import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { NO_MEAL, noRecipeMatchPicker, NOT_DECIDED, offerNoMeal, offerNotDecided, RATING_LABEL, type PickerOption } from '@/domain';
import { BottomSheet } from '@/ui/BottomSheet';
import { ChevronIcon } from '@/ui/icons';
import { SearchField } from '@/ui/SearchField';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

/** How many "From your stock" shows before a search. */
const FROM_STOCK = 1;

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
  /** "Search for new ideas" (agreed), with what's typed in the search box as a wish. */
  onIdeas?(wish: string): void;
  onClose(): void;
};

/** "Search for new ideas", or "Search for “halloumi” ideas" when something's typed. */
export function ideasLabel(query: string): string {
  const q = query.trim();
  return q ? `Search for “${q}” ideas` : 'Search for new ideas';
}

/** The meal picker (spec 4.4): for a day of the plan week, or tonight in the current week. */
export function MealPickerSheet({ visible, title, dayName, current, options, suggested, onSwap, people, onPick, onAddNew, onIdeas, onClose }: Props) {
  const [query, setQuery] = useState('');
  // The best one from stock (agreed); the rest are in All recipes.
  const matches = visible && suggested ? suggested(query) : [];
  const top = query.trim() ? matches : matches.slice(0, FROM_STOCK);
  const free = !!onSwap;
  const topIds = new Set(top.map((o) => o.id));
  const list = visible ? options(query).filter((o) => !topIds.has(o.id)) : [];
  const done = (fn: () => void) => () => {
    setQuery('');
    fn();
  };
  const actions: { label: string; onPress: () => void }[] = [];
  if (onSwap && current && !query.trim()) actions.push({ label: 'Swap with another day', onPress: onSwap });
  if (offerNoMeal(current, query)) actions.push({ label: 'No meal needed', onPress: () => onPick(NO_MEAL) });
  if (free && offerNotDecided(current, query)) actions.push({ label: 'Not decided yet', onPress: () => onPick(NOT_DECIDED) });
  const row = (o: PickerOption) => (
    <Tap
      key={o.id}
      onPress={done(() => onPick(o.id))}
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
        {onIdeas ? (
          <Tap
            onPress={done(() => onIdeas(query.trim()))}
            style={{ minHeight: 52, borderRadius: 14, backgroundColor: colour.surface, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}
          >
            <Text style={{ flex: 1, fontFamily: font.semibold, color: colour.primary }}>{ideasLabel(query)}</Text>
            <ChevronIcon size={16} color={colour.primary} />
          </Tap>
        ) : null}
        {list.length && (top.length || (free && !query.trim())) ? (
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
      </View>
    </BottomSheet>
  );
}
