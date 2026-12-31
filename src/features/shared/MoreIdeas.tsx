import { View } from 'react-native';

import { track } from '@/analytics';
import type { SuggestionKind } from '@/analytics/events';
import { listJoin, moreIdeas, NO_MEAL, RATING_LABEL, type DetailedIdea, type SuggestInput } from '@/domain';
import { usePlan } from '@/plan/store';
import { SheetButton } from '@/ui/SheetButton';
import { Tap } from '@/ui/Tap';
import { Eyebrow, Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

import { SuggestCard, type SuggestRow } from './SuggestCard';

type Props = {
  input: SuggestInput;
  /** The day's dinner now: not an idea. */
  current: string | null;
  onPick(id: string): void;
  onIdeas?(wish: string): void;
  onBack(): void;
};

/** "More ideas" in the dinner picker (agreed): why each one suits, what's at home for it and what to buy; then recipe sites. */
export function MoreIdeas({ input, current, onPick, onIdeas, onBack }: Props) {
  const usual = usePlan((s) => s.usual);
  const { plan, home, other } = moreIdeas(input, new Set(current ? [current] : []));
  const names = (keys: string[]) => listJoin(keys.map((k) => (input.cat[k]?.label ?? k).toLowerCase()));
  const groups: { title: string; kind: SuggestionKind; list: DetailedIdea[] }[] = [
    { title: 'Goes with your plan', kind: 'plan', list: plan },
    { title: 'Uses what you have', kind: 'stock', list: home },
    { title: 'Something different', kind: 'idea', list: other },
  ];
  const explore = (kind: SuggestionKind, wish: string) => () => {
    track('suggestion_explored', { kind, from: 'picker' });
    onIdeas?.(wish);
  };
  // One usual dinner, a different one each day.
  const usuals = usual.map((d) => (d.meal && d.meal !== NO_MEAL ? input.book[d.meal]?.name : undefined)).filter((n): n is string => !!n);
  const like = usuals.length ? usuals[input.today.d % usuals.length] : undefined;
  const online: SuggestRow[] = [
    { key: 'have', title: 'Uses what you have', link: true, onPress: explore('stock', '') },
    ...(like ? [{ key: 'usual', title: `Like ${like}`, link: true, onPress: explore('usual', `similar to ${like}`) }] : []),
    { key: 'new', title: 'Something new', link: true, onPress: explore('new', like ? `a change from ${like}` : 'something new') },
  ];
  return (
    <View style={{ gap: 18 }}>
      {groups.map(({ title, kind, list }) =>
        list.length ? (
          <View key={title} style={{ gap: 8 }}>
            <Eyebrow size={12} role="heading" aria-level={3}>{title}</Eyebrow>
            {list.map((x) => (
              <Tap
                key={x.recipe.id}
                onPress={() => {
                  track('suggestion_added', { kind, from: 'picker' });
                  onPick(x.recipe.id);
                }}
                style={{ minHeight: 56, backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, gap: 4 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                  <Text style={{ flex: 1, fontFamily: font.semibold }}>{x.recipe.name}</Text>
                  <Text style={{ fontSize: 13, color: colour.muted }}>{x.recipe.time}</Text>
                </View>
                {x.recipe.rating ? <Text style={{ fontSize: 13, fontFamily: font.semibold, color: colour.successText }}>{RATING_LABEL[x.recipe.rating]}</Text> : null}
                {kind === 'plan' ? <Text style={{ fontSize: 14, lineHeight: 19, fontFamily: font.semibold, color: colour.successText }}>{x.why}</Text> : null}
                {x.have.length ? <Text style={{ fontSize: 14, lineHeight: 19 }}>{`At home: ${names(x.have)}`}</Text> : null}
                <Text style={{ fontSize: 14, lineHeight: 19, color: colour.muted }}>{x.missing.length ? `To buy: ${names(x.missing)}` : 'Nothing to buy'}</Text>
              </Tap>
            ))}
          </View>
        ) : null,
      )}
      {onIdeas ? (
        <View style={{ gap: 8 }}>
          <Eyebrow size={12} role="heading" aria-level={3}>From recipe sites</Eyebrow>
          <SuggestCard rows={online} />
        </View>
      ) : null}
      <SheetButton kind="outline" label="Back to all dinners" onPress={onBack} />
    </View>
  );
}
