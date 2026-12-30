/** Where planning has got to: Home's Plan ahead card and the action bars. */
import { plural } from './format';
import type { PlanStep } from './types';

export const STEP_NAMES = ['Stock', 'Plan', 'Shop'] as const;

export type NextState = 'none' | 'progress' | 'ready' | 'done';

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

export type PlanAheadInput = Pick<PlanProgress, 'stepMax' | 'anyAnswered' | 'dinners'> & {
  /** Days with nothing chosen in the next seven, as said on the card: "today", "Sat". */
  toPlan: readonly string[];
  /** Whether anything still has to be bought for planned dinners, in any plan. */
  toBuy: boolean;
};

export type PlanAhead = { state: NextState; sub: string; /** The next step, or null when there isn't one. */ button: string | null; goTo: PlanStep };

export const ALL_PLANNED = 'Next 7 days planned';

/** "3 days to plan: Thu, Sat, Sun" */
export function toPlanLine(toPlan: readonly string[]): string {
  return toPlan.length ? `${plural(toPlan.length, 'day', 'days')} to plan: ${toPlan.join(', ')}` : ALL_PLANNED;
}

/** Home's Plan ahead card (agreed: was "Next shop"): what's left to plan, and a button that says the next step. */
export function planAhead({ stepMax, anyAnswered, dinners, toPlan, toBuy }: PlanAheadInput): PlanAhead {
  const say = (state: NextState, button: string | null, goTo: PlanStep, sub = toPlanLine(toPlan)): PlanAhead => ({ state, sub, button, goTo });
  if (toPlan.length) return stepMax >= 1 ? say('progress', `Plan ${plural(toPlan.length, 'day', 'days')}`, 1) : say(anyAnswered ? 'progress' : 'none', 'Check stock', 0);
  // Home's "Shop needed" opens the shop: one shopping button is enough (agreed).
  if (toBuy) return say('ready', null, 2);
  if (dinners) return say('progress', 'Finish shop', 2, 'Everything’s in');
  return say('done', null, 2);
}

export type SegmentState = 'done' | 'current' | 'todo';

/** The three bars on the Plan ahead card. */
export function stepSegments({ state, goTo }: Pick<PlanAhead, 'state' | 'goTo'>): { label: string; state: SegmentState }[] {
  return STEP_NAMES.map((label, i) => ({ label, state: state === 'done' || i < goTo ? 'done' : i === goTo && state !== 'none' ? 'current' : 'todo' }));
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
