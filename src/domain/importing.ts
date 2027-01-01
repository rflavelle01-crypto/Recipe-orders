/**
 * Recipe import, app side (spec section 8): checking a pasted link, reading amounts from ingredient
 * lines, matching them to the catalogue, and turning an imported recipe into an unsaved draft.
 */
import type { RawIngredient, RawRecipe } from '../../supabase/functions/_shared/recipe-source';

import type { Draft } from './draft';
import { listJoin, measured, startingQty } from './format';
import { plainName } from './ingredient';
import type { Catalogue, CatalogueItem, RecipeIngredient, RecipeSource, Unit } from './types';

export type { RawIngredient, RawRecipe };
export type ImportMethod = 'link' | 'photo';

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

export const URL_HELP = 'Works with most recipe sites, e.g. BBC Good Food.';
export const URL_EMPTY = 'Paste a recipe link first.';
export const URL_INVALID = 'That doesn’t look like a link. It should start with https://';
export const LINK_NOTE = 'Imported from the link. Check the amounts, then add it.';
export const PHOTO_NOTE = 'Read from your photo. Check every amount before saving.';

/** Why an import failed, in words (new copy, milestone 7). */
export const IMPORT_FAILED = {
  fetch_failed: 'We couldn’t open that page. Check the link and try again.',
  no_recipe_found: 'We couldn’t find a recipe on that page. Try another link, or write it in yourself.',
  unreadable_photo: 'We couldn’t read a recipe in that photo. Try again with the page flat and in good light.',
  timeout: 'That took too long. Try again.',
  daily_limit: 'You’ve used today’s 10 photo imports. Try again tomorrow, or write it in yourself.',
  unknown: 'Something went wrong. Try again.',
} as const;

export type ImportFailure = keyof typeof IMPORT_FAILED | 'invalid_url';

/** "Not matched: 2 tbsp mirin and 1 star anise. Add them with + Add ingredient if you need them." */
export function unmatchedLine(lines: readonly string[]): string {
  return `Not matched: ${listJoin(lines)}. Add ${lines.length === 1 ? 'it' : 'them'} with + Add ingredient if you need ${lines.length === 1 ? 'it' : 'them'}.`;
}

/** The prototype's link check: a scheme, then a host with a dot. */
export function urlProblem(u: string): string | null {
  const t = u.trim();
  if (!t) return URL_EMPTY;
  return /^https?:\/\/[^\s.]+\.[^\s]+/i.test(t) ? null : URL_INVALID;
}

// ---------------------------------------------------------------------------
// Amounts
// ---------------------------------------------------------------------------

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

/** Units as they appear in recipes, to the app's. */
const UNIT_WORDS: [RegExp, string][] = [
  [/^(kg|kgs|kilo|kilos|kilograms?)$/, 'kg'],
  [/^(g|gr|grams?|grammes?)$/, 'g'],
  [/^(ml|millilitres?|milliliters?)$/, 'ml'],
  [/^(l|litres?|liters?)$/, 'l'],
  [/^(tbsp|tbsps|tbs|tablespoons?)$/, 'tbsp'],
  [/^(tsp|tsps|teaspoons?)$/, 'tsp'],
  [/^(tins?|cans?)$/, 'tins'],
  [/^(jars?)$/, 'jars'],
  [/^(cloves?)$/, 'cloves'],
  [/^(fillets?)$/, 'fillets'],
  [/^(sheets?)$/, 'sheets'],
  [/^(pots?)$/, 'pots'],
  [/^(pinch(es)?|dash(es)?)$/, 'pinch'],
  [/^(handfuls?|bunch(es)?|sprigs?|packs?|packets?|bags?|slices?|knobs?|splash(es)?|cups?|oz|lb|lbs)$/, 'other'],
];

export function normaliseUnit(word: string | null | undefined): string | null {
  if (!word) return null;
  const w = word.toLowerCase().replace(/\.$/, '');
  return UNIT_WORDS.find(([re]) => re.test(w))?.[1] ?? null;
}

export type ParsedLine = { qty: number | null; unit: string | null; rest: string };

function number(token: string): number | null {
  const t = token.replace(/,/g, '.');
  if (FRACTIONS[t] !== undefined) return FRACTIONS[t]!;
  const mixed = /^(\d+)([½¼¾⅓⅔⅛])$/.exec(t);
  if (mixed) return Number(mixed[1]) + FRACTIONS[mixed[2]!]!;
  const frac = /^(\d+)\/(\d+)$/.exec(t);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/**
 * The amount at the start of an ingredient line: "500g beef mince", "2 x 400g tins chopped
 * tomatoes", "1½ tbsp curry paste", "2-3 garlic cloves". A pack count ("2 x 400g tins") wins.
 */
export function parseLine(line: string): ParsedLine {
  let s = line.trim().replace(/^[-•*]\s*/, '');
  // Glue numbers to the units they're written against ("500g" → "500 g"), and split ranges.
  s = s.replace(/(\d)([a-zA-Z]+)\b/g, '$1 $2').replace(/(\d)\s*(?:-|–|to)\s*\d+(\.\d+)?/g, '$1');
  const tokens = s.split(/\s+/);
  let qty: number | null = null;
  let i = 0;
  // "1 1/2", "1 ½"
  while (i < tokens.length) {
    const n = number(tokens[i]!);
    if (n === null) break;
    qty = (qty ?? 0) + n;
    i++;
  }
  // "a pinch of sugar"
  const pinch = qty === null ? tokens.slice(0, 2).findIndex((t) => normaliseUnit(t) === 'pinch') : -1;
  if (pinch === 0 || (pinch === 1 && /^an?$/i.test(tokens[0]!))) {
    qty = 1;
    i = pinch;
  }
  let unit = qty !== null ? normaliseUnit(tokens[i]) : null;
  if (unit) i++;
  // "2 x 400 g tins": the count of tins, not the grams.
  if (qty !== null && /^x$/i.test(tokens[i] ?? '')) {
    const size = number(tokens[i + 1] ?? '');
    if (size !== null) {
      const sizeUnit = normaliseUnit(tokens[i + 2]);
      i += sizeUnit ? 3 : 2;
      const pack = normaliseUnit(tokens[i]);
      if (pack && pack !== 'other') {
        unit = pack;
        i++;
      } else unit = 'packs';
    } else i++;
  } else if (qty !== null && (unit === 'g' || unit === 'ml' || unit === 'kg') && normaliseUnit(tokens[i])) {
    // "400 g tin chopped tomatoes": one tin of that size.
    const pack = normaliseUnit(tokens[i])!;
    // "284 ml pot double cream" says how much cream.
    if (pack === 'pots') i++;
    else if (pack !== 'other') {
      qty = 1;
      unit = pack;
      i++;
    }
  }
  if (/^of$/i.test(tokens[i] ?? '')) i++;
  return { qty, unit, rest: tokens.slice(i).join(' ') };
}

// ---------------------------------------------------------------------------
// Matching to the catalogue
// ---------------------------------------------------------------------------

/** Words that say nothing about which ingredient it is. */
const NEUTRAL = new Set(
  'more another warm flaky golden a an the of to for fresh large small medium big little ripe chopped finely roughly thinly sliced diced minced crushed grated peeled deseeded trimmed halved quartered drained rinsed tinned canned dried frozen boneless skinless lean extra free range free-range organic whole about approx plus optional good quality red green yellow orange white brown'.split(' '),
);
/** Words in front of a match that make it a different ingredient ("spring onions", "black pepper"). */
const CONFLICT = new Set(
  'garlic and or spring sweet black ground cayenne vegetable veg beef pork lamb chicken fish soy sesame olive coconut peanut tomato sun-dried sundried smoked plain self-raising cream cottage cream'.split(' '),
);
/** Words just after a match that make it a different product ("tomato paste", "lime juice"). */
const AFTER = new Set('wine bread noodle cake biscuit butter chutney jam syrup crisp dressing mayonnaise extract essence granule pickle relish salt sugar cracker paste puree sauce stock juice powder oil flake ketchup soup seed milk cream cheese vinegar zest'.split(' '));
/** Packaging words in catalogue labels that a recipe line won't use. */
const PACKAGING = new Set(['pots', 'pot', 'ring', 'fillets', 'fillet', 'wraps', 'wrap', 'jar', 'jars', 'tins', 'tin']);

/** What a plain word most likely means: "1 onion", "300ml cream". */
const USUALLY: Record<string, string> = {
  onion: 'Brown onions', potato: 'Maris Piper potatoes', cream: 'Double cream', rice: 'Basmati rice', milk: 'Semi-skimmed milk', flour: 'Plain flour', sugar: 'Caster sugar', oil: 'Vegetable oil',
  mushroom: 'Chestnut mushrooms', pepper: 'Mixed peppers', chilli: 'Red chillies', stock: 'Chicken stock pots', mustard: 'Dijon mustard', vinegar: 'White wine vinegar', lentil: 'Red lentils', noodle: 'Medium egg noodles',
  bread: 'White bread', yoghurt: 'Natural yoghurt', salt: 'Table salt', sausage: 'Pork sausages', lettuce: 'Romaine lettuce', bacon: 'Smoked back bacon', ginger: 'Root ginger', cabbage: 'Savoy cabbage',
};

/** "tomatoes" → "tomato", "leeks" → "leek", "potatoes" → "potato", "chillies" → "chilli". */
export function singular(w: string): string {
  if (w.length <= 3) return w;
  if (w === 'chillies') return 'chilli';
  if (/^(leaves|loaves)$/.test(w)) return `${w.slice(0, -3)}f`;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (/(oes|ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

export const words = (s: string) =>
  plainName(s)
    .replace(/\(.*?\)/g, ' ')
    .split(/[^a-z-]+/)
    .filter(Boolean)
    .map(singular);

type Key = { k: string; head: string; mods: string[]; all: Set<string> };

/** A label's matching key: up to the first comma, numbers and packaging words dropped. "Beef mince 5% fat" → beef mince. */
function keyOf(k: string, item: CatalogueItem): Key {
  const main = item.label.split(',')[0]!;
  const cut = main.split(/\s+/).findIndex((t) => /\d/.test(t));
  const ws = words(cut > 0 ? main.split(/\s+/).slice(0, cut).join(' ') : main).filter((w) => !PACKAGING.has(w) && !PACKAGING.has(`${w}s`));
  const head = ws[ws.length - 1] ?? '';
  return { k, head, mods: ws.slice(0, -1), all: new Set(words(item.label)) };
}

export type Match = { k: string; confidence: number };

/** Below this, a line is listed for the cook to add by hand. */
export const MATCH_THRESHOLD = 0.6;

/**
 * The catalogue item an ingredient name is most likely to be, with a confidence from 0 to 1:
 * the label's main word must appear (0.6), each of its other words adds up to 0.4, and a word
 * just before it that names something else ("spring onions") rules it out.
 */
export function matchIngredient(name: string, cat: Catalogue): Match | null {
  const line = words(name.split(',')[0]!);
  let best: (Match & { tie: number }) | null = null;
  for (const [k, item] of Object.entries(cat)) {
    const key = keyOf(k, item);
    if (!key.head) continue;
    const at = line.lastIndexOf(key.head);
    if (at < 0) continue;
    const before = line[at - 1];
    if (before && !key.all.has(before) && !NEUTRAL.has(before) && CONFLICT.has(before)) continue;
    const after = line[at + 1];
    if (after && !key.all.has(after) && AFTER.has(after)) continue;
    // Its other words come before the main one. A colour alone isn't enough: "red pepper" isn't Roasted red peppers.
    const said = key.mods.filter((m) => line.lastIndexOf(m, at) >= 0);
    const telling = key.mods.filter((m) => !NEUTRAL.has(m));
    const found = telling.length && !telling.some((m) => said.includes(m)) ? 0 : said.length;
    // "almond milk" isn't Semi-skimmed milk: each says which kind, and they differ.
    if (before && !key.all.has(before) && !NEUTRAL.has(before) && !found && key.mods.length) continue;
    const mods = key.mods.length ? found / key.mods.length : 1;
    const confidence = Math.round((0.6 + 0.4 * mods) * 100) / 100;
    // Between equals: the one sharing most words, then the one naming the end of the line, then the usual kind.
    const tie = found * 4 + (after ? 0 : 2) + (USUALLY[key.head] === item.label ? 1 : 0);
    if (!best || confidence > best.confidence || (confidence === best.confidence && tie > best.tie)) best = { k, confidence, tie };
  }
  return best && { k: best.k, confidence: best.confidence };
}

// ---------------------------------------------------------------------------
// Draft
// ---------------------------------------------------------------------------

const round = (q: number, unit: Unit) => (measured(unit) ? Math.max(1, Math.round(q)) : Math.max(0.5, Math.round(q * 2) / 2));

/** Grams or millilitres in each. */
const SIZES: Partial<Record<string, number>> = { g: 1, ml: 1, kg: 1000, l: 1000, tbsp: 15, tsp: 5, pinch: 1 };

/** An amount in the catalogue's unit, or the editor's starting amount when the units don't line up. */
export function amountFor(p: Pick<ParsedLine, 'qty' | 'unit'>, item: CatalogueItem): number {
  const { qty, unit } = p;
  const fallback = startingQty(item.unit, item.pack);
  // "olive oil, for frying", "sea salt"
  if (qty === null || qty <= 0) return item.unit === 'ml' ? Math.min(fallback, 15) : / salt$/.test(item.label) ? 5 : fallback;
  if (measured(item.unit)) {
    const size = unit ? SIZES[unit] : undefined;
    return size ? round(qty * size, item.unit) : fallback;
  }
  // Counted things: a plain count, or the same packaging.
  if (unit === null || unit === item.unit || unit === 'packs') return round(qty, item.unit);
  return fallback;
}

/** "40 min", "1 hr", "1 hr 15", as the recipes are written. */
export function timeLabel(minutes: number | null): string {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} hr${m ? ` ${m}` : ''}` : `${m} min`;
}

export type ImportedDraft = { draft: Draft; unmatched: string[]; matched: number };

/** An imported recipe as an unsaved draft. Lines that don't match the catalogue are listed, not guessed. */
export function draftFromImport(raw: RawRecipe, cat: Catalogue, method: ImportMethod): ImportedDraft {
  const ings: RecipeIngredient[] = [];
  const unmatched: string[] = [];
  for (const line of raw.ingredients) {
    const parsed = parseIngredient(line);
    const m = matchIngredient(line.name ?? parsed.rest, cat);
    if (!m || m.confidence < MATCH_THRESHOLD) {
      unmatched.push(line.text);
      continue;
    }
    const q = amountFor(parsed, cat[m.k]!);
    const same = ings.find((x) => x.k === m.k);
    if (same) same.q = round(same.q + q, cat[m.k]!.unit);
    else ings.push({ k: m.k, q });
  }
  const source: RecipeSource = method === 'link' ? 'imported' : 'cookbook';
  const base = Math.min(12, Math.max(1, raw.servings ?? 2));
  return {
    draft: { id: null, name: raw.name.trim().slice(0, 120), time: timeLabel(raw.minutes), base, source, ings, steps: [...raw.steps], ...(raw.url ? { sourceUrl: raw.url } : {}) },
    unmatched,
    matched: ings.length,
  };
}

/** A photo line comes already split; a page line is parsed. */
function parseIngredient(line: RawIngredient): ParsedLine {
  if (line.name !== undefined && (line.quantity !== undefined || line.unit !== undefined)) {
    return { qty: line.quantity ?? null, unit: line.unit ? normaliseUnit(line.unit) ?? 'other' : null, rest: line.name };
  }
  return parseLine(line.text);
}
