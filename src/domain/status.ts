/** Where planning has got to: Home's Plan ahead card and the action bars. */
import { plural } from './format';
import type { PlanStep } from './types';

export const STEP_NAMES = ['Stock', 'Plan', 'Shop'] as const;

export type PlanProgress = {
  step: PlanStep;
  /** The furthest step reached. */
  stepMax: PlanStep;
  /** Any stock-take answer given. */
  anyAnswered: boolean;
  /** Days with anything chosen, "No meal needed" included. */
  planned: number;
  /** Planned dinners (recipes, not "No meal needed"). */
  dinners: number;
  /** Stock items still to check. */
  open: number;
  listCount: number;
  ticked: number;
  /** Any dinner from today on, in finished plans too. */
  anyDinner?: boolean;
};

export const ALL_PLANNED = 'Next 7 days planned';

export type PlanAhead = { state: 'none' | 'progress'; button: string; goTo: PlanStep };

/** Home's Plan ahead button: starts the steps at Stock, or picks them up at Plan. */
export function planAhead({ stepMax, anyAnswered }: Pick<PlanProgress, 'stepMax' | 'anyAnswered'>): PlanAhead {
  if (stepMax >= 1) return { state: 'progress', button: 'Continue planning', goTo: 1 };
  return { state: anyAnswered ? 'progress' : 'none', button: anyAnswered ? 'Continue planning' : 'Start planning', goTo: 0 };
}

/** Plan's button when every dinner's food is in. */
export const PLAN_DONE = 'Done';

export type PlanAction = { label: string; disabled: boolean };

/**
 * The primary action for each step of planning ahead. A shop can be finished at any time once
 * something's ticked (agreed): what isn't stays on the list.
 */
export function planAction(p: PlanProgress): PlanAction {
  switch (p.step) {
    case 0:
      // Nothing to wait for: what isn't ticked as there counts as gone (agreed).
      return { label: 'Next: plan', disabled: false };
    case 1:
      // A dinner can be on a day of a finished plan, with nothing left to plan here: it still counts.
      if (p.dinners || (p.anyDinner && p.listCount)) return { label: p.listCount ? `Next: shop · ${plural(p.listCount, 'item', 'items')}` : 'Next: shop', disabled: false };
      return p.anyDinner ? { label: PLAN_DONE, disabled: false } : { label: 'Add a dinner first', disabled: true };
    case 2: {
      const notGot = p.listCount - p.ticked;
      if (notGot && !p.ticked) return { label: 'Tick what you’ve got first', disabled: true };
      return { label: notGot ? `Finish shop · ${notGot} not got` : 'Finish shop', disabled: false };
    }
  }
}

/** Moving to a step raises the furthest step reached. */
export function goToStep(stepMax: PlanStep, step: PlanStep): { step: PlanStep; stepMax: PlanStep } {
  return { step, stepMax: Math.max(stepMax, step) as PlanStep };
}

/** Planning ahead's place in the steps: "Step 2 of 3". */
export const stepLine = (step: PlanStep) => `Step ${step + 1} of ${STEP_NAMES.length}`;

/** The Plan tab's dot note while the plan is past the stock take, e.g. "in progress: Plan". */
export function planDotNote(step: PlanStep): string | null {
  return step > 0 ? `in progress: ${STEP_NAMES[step]}` : null;
}
