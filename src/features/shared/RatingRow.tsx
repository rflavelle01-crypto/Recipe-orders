import { View } from 'react-native';

import { RATING_LABEL, type Rating } from '@/domain';
import { useRecipes } from '@/recipes/store';
import { Tap } from '@/ui/Tap';
import { Text } from '@/ui/Text';
import { colour, font } from '@/ui/tokens';

const ON: Record<Rating, { bg: string; fg: string }> = {
  favourite: { bg: colour.success, fg: colour.surface },
  not_again: { bg: colour.ink, fg: colour.surface },
};

/** Favourite or Not again (agreed). Tapping the chosen one again clears it. */
export function RatingRow({ id, title, from }: { id: string; title: string; from: 'tonight' | 'recipe' }) {
  const rating = useRecipes((s) => s.recipes.find((r) => r.id === id)?.rating);
  return (
    <View role="group" aria-label={title} style={{ backgroundColor: colour.surface, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, gap: 10 }}>
      <Text style={{ fontFamily: font.semibold }}>{title}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['favourite', 'not_again'] as const).map((r) => {
          const on = rating === r;
          return (
            <Tap
              key={r}
              pressed={on}
              onPress={() => void useRecipes.getState().rate(id, r, from)}
              style={{ flex: 1, minHeight: 48, borderRadius: 24, borderWidth: 1.5, borderColor: on ? ON[r].bg : colour.outline, backgroundColor: on ? ON[r].bg : colour.surface, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: font.semibold, color: on ? ON[r].fg : colour.ink }}>{RATING_LABEL[r]}</Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}
