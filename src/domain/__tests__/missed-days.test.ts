import { recipeBook, setMissing, tonight, topUpList, undoChange, type Day } from '@/domain';
import { CAT, MEALS } from '@/domain/seed/prototype';

const book = recipeBook(MEALS);
const on = (meal: string): Day => ({ meal, serves: 2 });
// Two dinners that share an ingredient, bought for the first and to buy for the second.
const [a, b, k] = MEALS.flatMap((x) => MEALS.flatMap((y) => (x === y ? [] : x.ings.filter((i) => y.ings.some((j) => j.k === i.k)).map((i) => [x.id, y.id, i.k] as const))))[0]!;
const days = [on(a), on(b)];
const none = { missed: [], topped: {}, missedDays: {} };
const missingOn = (m: ReturnType<typeof setMissing>, today: number) => {
  const t = tonight({ days, book, cat: CAT, today, ...m });
  return t.kind === 'meal' ? t.missing : null;
};

test('an item to buy for a changed dinner is missing from that dinner alone', () => {
  const m = setMissing(none, [k], 1);
  expect(missingOn(m, 0)).toEqual([]);
  expect(missingOn(m, 1)).toEqual([CAT[k]!.label]);
  expect(topUpList({ days, book, cat: CAT, today: 0, ...m, labels: ['Mon', 'Tue'] })[0]!.forDays).toEqual(['Tue']);
});

test('one missed in the shop is missing from every dinner, and a changed day does not narrow it', () => {
  const m = setMissing({ missed: [k], topped: {} }, [k], 1);
  expect(m.missedDays).toEqual({});
  expect(missingOn(m, 0)).toEqual([CAT[k]!.label]);
  expect(setMissing(m, [], 1).missed).toEqual([k]);
});

test('already bought: only the new day needs more; days come and go', () => {
  expect(setMissing({ missed: [k], topped: { [k]: true } }, [k], 1)).toEqual({ missed: [k], topped: {}, missedDays: { [k]: [1] } });
  const both = setMissing(setMissing(none, [k], 0), [k], 1);
  expect(both.missedDays[k]).toEqual([0, 1]);
  expect(setMissing(both, [], 0).missedDays[k]).toEqual([1]);
  expect(setMissing(setMissing(both, [], 0), [], 1)).toEqual(none);
});

test('undo moves the same stock back and waits for what the old dinner did', () => {
  expect(undoChange({ stock: [{ k: 'mince', q: 500, note: 'x' }, { k: 'lime', q: -1, note: '' }], topUp: ['halloumi'] }, 'Halloumi wraps', ['coconut'])).toEqual({
    stock: [{ k: 'mince', q: -500, note: '' }, { k: 'lime', q: 1, note: 'Not used: Halloumi wraps' }],
    topUp: ['coconut'],
  });
});
