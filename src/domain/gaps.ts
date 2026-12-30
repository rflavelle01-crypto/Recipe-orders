/** After the shop: what was got, and what's still to buy. */
import type { ListItem } from './list';
import type { Day, RecipeBook } from './types';
import { dayNeeds } from './week';

export type Ticks = Partial<Record<string, boolean>>;

/** Ingredient rows left unticked. Regulars never count as missing for dinners. */
export function missingKeys(list: readonly ListItem[], ticked: Ticks): Set<string> {
  return new Set(list.filter((i) => i.kind === 'ingredient' && !ticked[i.key]).map((i) => i.key));
}

/**
 * What the plan's dinners go without after the shop, in first-seen order. Anything already bought for
 * a day isn't missing. It stays on the Shop list until it's bought or its dinner is over or changed.
 */
export function notBought(days: readonly Day[], book: RecipeBook, missing: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  for (const d of days) for (const k of dayNeeds(d, book).keys()) if (missing.has(k)) out.add(k);
  return [...out];
}
