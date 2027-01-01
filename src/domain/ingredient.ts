/** Ingredients of your own (agreed), and finding one in the list. */
import { formatQty } from './format';
import { AISLES, type Aisle, type Catalogue, type CatalogueItem, type Unit } from './types';

/** Lower case without accents or apostrophes. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase();

export const slugOf = (name: string) =>
  fold(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** "300g", "500ml", "6 pack", "jar". */
export function packLabelFor(unit: Unit, pack: number): string {
  if (unit === 'g' || unit === 'ml') return formatQty(pack, unit);
  if (unit === 'jars' && pack === 1) return 'jar';
  if (unit === 'fillets') return `${pack} fillets`;
  return pack === 1 ? 'loose' : `${pack} pack`;
}

/** Other names for things, as people type them and recipes write them. */
const ALIASES: [RegExp, string][] = [
  [/\btomato paste\b/g, 'tomato puree'],
  [/\b(cheddar|parmesan|feta|mozzarella|halloumi|gruyere|mascarpone|ricotta|stilton|brie|paneer) cheese\b/g, '$1'],
  [/\bparmigiano( reggiano)?\b/g, 'parmesan'],
  [/\b(?:minced|ground) (beef|pork|lamb|turkey|chicken)\b/g, '$1 mince'],
  [/\bmiso paste\b/g, 'miso'],
  [/\bcilantro\b/g, 'coriander'],
  [/\beggplants?\b/g, 'aubergine'],
  [/\bzucchinis?\b/g, 'courgette'],
  [/\b(?:scallions?|green onions?|salad onions?)\b/g, 'spring onion'],
  [/\bshrimps?\b/g, 'prawn'],
  [/\b(?:bell peppers?|capsicums?)\b/g, 'pepper'],
  [/\b(?:chilis?|chiles?|chillies)\b/g, 'chilli'],
  [/\bcorn ?starch\b/g, 'cornflour'],
  [/\b(?:heavy|thickened) cream\b/g, 'double cream'],
  [/\ball[- ]purpose flour\b/g, 'plain flour'],
  [/\b(?:powdered|confectioners) sugar\b/g, 'icing sugar'],
  [/\b(garlic|onion) powder\b/g, '$1 granules'],
  [/\barugula\b/g, 'rocket'],
  [/\bsnow peas?\b/g, 'mangetout'],
  [/\byogurt\b/g, 'yoghurt'],
  [/\b(?:bbq|barbeque)\b/g, 'barbecue'],
  [/\bprosciutto\b/g, 'parma ham'],
  [/\b(?:mayo)\b/g, 'mayonnaise'],
  [/\bspuds?\b/g, 'potato'],
  [/\bbaking soda\b/g, 'bicarbonate of soda'],
];
/** Folded, with other names changed to the list's. */
export const plainName = (s: string) => ALIASES.reduce((t, [re, to]) => t.replace(re, to), fold(s));

/** Words typed that say nothing about which ingredient it is. */
const FILLER = new Set(['fresh', 'a', 'an', 'the', 'of', 'some', 'and', 'with', 'for', 'tin', 'tinned', 'pack', 'jar', 'bag']);
const stem = (w: string) => (w.length > 3 ? w.replace(/(?:oes|es|s)$/, (e) => (e === 'oes' ? 'o' : e === 'es' ? 'e' : '')) : w);

/**
 * How well a name fits what was typed, lowest first; null when it doesn't. Every word typed must
 * be in it, in any order: "fresh cream" finds Double cream.
 */
export function searchRank(label: string, query: string): number | null {
  const typed = plainName(query).split(/[^a-z0-9-]+/).filter(Boolean);
  const asked = typed.filter((w) => !FILLER.has(w));
  const ws = (asked.length ? asked : typed).map(stem);
  const name = fold(label);
  if (!ws.every((w) => name.includes(w))) return null;
  const starts = name.split(/[^a-z0-9-]+/);
  return ws.every((w) => starts.some((s) => s.startsWith(w))) ? 0 : 1;
}

/** The listed ingredient with this very name. */
export function sameName(cat: Catalogue, name: string): string | undefined {
  const s = slugOf(name);
  return Object.keys(cat).find((k) => slugOf(cat[k]!.label) === s);
}

/** How an ingredient of your own is counted. */
export const MEASURES = [
  { unit: '', label: 'Each' },
  { unit: 'g', label: 'Grams' },
  { unit: 'ml', label: 'Millilitres' },
] as const satisfies readonly { unit: Unit; label: string }[];
export type Measure = (typeof MEASURES)[number]['unit'];

export const NAME_MAX = 60;
export type NewIngredient = { name: string; aisle: Aisle; unit: Measure; pack: string };
export const newIngredient = (name: string): NewIngredient => ({ name: name.trim().replace(/^./, (c) => c.toUpperCase()).slice(0, NAME_MAX), aisle: AISLES[0], unit: '', pack: '1' });
/** A usual pack, filled in when the measure changes. */
export const usualPack = (unit: Measure) => (unit === '' ? '1' : '250');

export type Problem = { field: 'name' | 'pack'; text: string };
/** The list entry for it, or what's wrong. */
export function checkIngredient(n: NewIngredient): { item: CatalogueItem } | { problem: Problem } {
  const label = n.name.trim();
  if (!slugOf(label)) return { problem: { field: 'name', text: 'Give it a name.' } };
  const pack = Number(n.pack.trim());
  if (!/^\d+$/.test(n.pack.trim()) || pack < 1 || pack > 10_000) return { problem: { field: 'pack', text: 'Use a whole number from 1 to 10000.' } };
  return { item: { label: label.slice(0, NAME_MAX), unit: n.unit, aisle: n.aisle, pack, packLabel: packLabelFor(n.unit, pack) } };
}
