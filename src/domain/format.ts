/** Number and quantity formatting, as the prototype shows it. */
import type { Unit } from './types';

/** One decimal place; a half shows as "½" ("½", "1½", "2.3"). */
export function nice(n: number): string {
  const r = Math.round(n * 10) / 10;
  const w = Math.floor(r);
  if (Math.abs(r - w - 0.5) < 0.01) return (w ? String(w) : '') + '½';
  return String(r);
}

/**
 * A quantity with its unit: "350g", "1.1kg", "300ml", "1½ litres", "½ jar", "1 tin", "2 tins", "3".
 * Units are singular at 1 or less.
 */
export function formatQty(q: number, unit: Unit): string {
  if (unit === 'g') return q >= 1000 ? `${nice(q / 1000)}kg` : `${Math.round(q)}g`;
  if (unit === 'ml') return q >= 1000 ? `${nice(q / 1000)} ${q > 1000 ? 'litres' : 'litre'}` : `${Math.round(q)}ml`;
  const s = nice(q);
  if (!unit) return s;
  return `${s} ${q <= 1 ? unit.replace(/s$/, '') : unit}`;
}

/** Weighed or poured, rather than counted. */
export const measured = (unit: Unit) => unit === 'g' || unit === 'ml';

/** How much one tap on a quantity stepper changes an amount. */
export function stepFor(unit: Unit): number {
  return measured(unit) ? 50 : unit === 'jars' ? 0.5 : 1;
}

/** Small weights, such as spices, go 5 at a time up to 50 (agreed). */
const SMALL_STEP = 5;

/** A stepped quantity. Never goes below one step. */
export function stepQty(q: number, unit: Unit, direction: 1 | -1): number {
  const st = stepFor(unit);
  if (measured(unit) && (direction < 0 ? q <= st : q < st)) return Math.max(SMALL_STEP, Math.min(st, q + direction * SMALL_STEP));
  return Math.max(st, q + direction * st);
}

/** Starting amount for an ingredient added in the editor: `min(pack, 200)` for weights, 10 from a small jar or bunch, otherwise 1. */
export function startingQty(unit: Unit, pack: number): number {
  if (!measured(unit)) return 1;
  return pack <= 50 ? Math.min(pack, 10) : Math.min(pack, 200);
}

/** "1 item", "3 items". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "A", "A and B", "A, B and C". */
export function listJoin(items: readonly string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The part of a catalogue name before any comma, lower-cased: "Chicken thighs, boneless" → "chicken thighs". */
export function shortName(label: string): string {
  return (label.split(',')[0] ?? label).toLowerCase();
}
