import { planNeeds, readyLine, recipeBook, shoppedNeeds, type Day, type Recipe } from '@/domain';
import { CAT, MEALS } from '@/domain/seed/prototype';

const recipe = (id: string, ings: [string, number][]): Recipe => ({ ...MEALS[0]!, id, base: 2, ings: ings.map(([k, q]) => ({ ...MEALS[0]!.ings[0]!, k, q })) });
const book = recipeBook([recipe('a', [['spinach', 100], ['lime', 1]]), recipe('b', [['spinach', 100]])]);
const on = (meal: string | null, serves = 2): Day => ({ meal, serves });

test('earlier days use what is at home first; a short amount is still needed', () => {
  const needs = (spinach: number) => planNeeds({ days: [on('a'), on(null), on('b')], book, pantry: { spinach, lime: 1 }, ticked: {} });
  expect(needs(200)).toEqual([[], [], []]);
  expect(needs(100)).toEqual([[], [], ['spinach']]);
  expect(needs(50)).toEqual([['spinach'], [], ['spinach']]);
  expect(planNeeds({ days: [on('b', 4)], book, pantry: { spinach: 100 }, ticked: {} })).toEqual([['spinach']]);
});

test('ticking it in the shop covers every day; a day already shopped for needs nothing more', () => {
  expect(planNeeds({ days: [on('a'), on('b')], book, pantry: {}, ticked: { spinach: true } })).toEqual([['lime'], []]);
  expect(planNeeds({ days: [{ ...on('a'), bought: on('a') as NonNullable<Day['bought']> }], book, pantry: {}, ticked: {} })).toEqual([[]]);
});

test('a shopped day needs what was missed, for its own dinner and until it is bought', () => {
  const week = { days: [on('a'), on('b')], missed: ['spinach', 'lime'], topped: {}, missedDays: { spinach: [1] } };
  expect(shoppedNeeds(week, 0, on('a'), book)).toEqual(['lime']);
  expect(shoppedNeeds(week, 1, on('b'), book)).toEqual(['spinach']);
  expect(shoppedNeeds({ ...week, topped: { spinach: true } }, 1, on('b'), book)).toEqual([]);
});

test('in words', () => {
  expect(readyLine([], CAT)).toBe('All ingredients in');
  expect(readyLine(['lime', 'spinach'], CAT)).toMatch(/^Still need .+ and .+$/);
  expect(readyLine(['lime', 'spinach', 'mince'], CAT)).toBe('Still need 3 things');
});
