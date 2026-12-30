/** Plan tab labels added in milestone 4 (prototype renderVals: steps, tabs, picker). */
import { noRecipeMatchPicker, planDotNote, stepLine, type PlanStep } from '..';

test('Plan ahead says which step you are on', () => {
  expect([0, 1, 2].map((i) => stepLine(i as PlanStep))).toEqual(['Step 1 of 3', 'Step 2 of 3', 'Step 3 of 3']);
});

test('the Plan tab dot shows from the Days step on', () => {
  expect(planDotNote(0)).toBeNull();
  expect(planDotNote(1)).toBe('in progress: Days');
  expect(planDotNote(2)).toBe('in progress: Shop');
});

test('the picker’s empty search', () => {
  expect(noRecipeMatchPicker('katsu')).toBe('No recipes match “katsu”.');
});
