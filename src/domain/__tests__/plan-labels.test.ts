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

test('finishing: the toast and the Gaps footer name the week', () => {
  // Imported here rather than above: they live with the store and the screen.
  const { finishedToast } = jest.requireActual('@/plan/store') as typeof import('@/plan/store');
  const { repeatLine } = jest.requireActual('@/features/plan/GapsStep') as typeof import('@/features/plan/GapsStep');
  // Finished ahead of its Monday, Home switches on the Monday; on or after it, straight away.
  expect(finishedToast('2026-12-21', { y: 2026, m: 12, d: 17 })).toBe('Week of 21 Dec is set. Home shows it from Monday.');
  expect(finishedToast('2026-12-21', { y: 2026, m: 12, d: 21 })).toBe('Week of 21 Dec is set. Home now shows it.');
  expect(finishedToast('2026-12-14', { y: 2026, m: 12, d: 17 })).toBe('Week of 14 Dec is set. Home now shows it.');
  expect(repeatLine({ y: 2026, m: 12, d: 21 })).toBe('Once you’re done, Home shows this week from Mon 21 Dec.');
});
