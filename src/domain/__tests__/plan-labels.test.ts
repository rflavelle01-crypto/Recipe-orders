/** Plan tab labels added in milestone 4 (prototype renderVals: steps, tabs, picker). */
import { noRecipeMatchPicker, planDotNote, STEP_TITLES, stepBarLabel } from '..';

test('step titles', () => {
  expect(STEP_TITLES).toEqual(["What's at home?", 'Plan the week', 'Shop', 'Anything missing?']);
});

test('step bar labels say which steps are done, current or still to come', () => {
  expect([0, 1, 2, 3].map((i) => stepBarLabel(i, 1, 2))).toEqual([
    'Step 1 of 4: Stock, done',
    'Step 2 of 4: Week, current',
    'Step 3 of 4: Shop, done',
    'Step 4 of 4: Gaps, not started yet',
  ]);
});

test('the Plan tab dot shows from the Week step on', () => {
  expect(planDotNote(0)).toBeNull();
  expect(planDotNote(1)).toBe('in progress: Week');
  expect(planDotNote(3)).toBe('in progress: Gaps');
});

test('the picker’s empty search', () => {
  expect(noRecipeMatchPicker('katsu')).toBe('No recipes match “katsu”.');
});
