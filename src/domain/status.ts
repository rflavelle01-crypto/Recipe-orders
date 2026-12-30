/** Where planning has got to: Home's Plan ahead card and the action bars. */
import { plural } from './format';
import type { PlanStep } from './types';

export const STEP_NAMES = ['Stock', 'Days', 'Shop'] as const;

export type NextState = 'none' | 'progress' | 'ready' | 'done';

export const NEXT_LABEL: Record<NextState, string> = {
  none: 'Not started',
  progress: 'In progress',
  ready: 'Ready to shop',
  done: 'All planned',
};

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
};

export type PlanAheadInput = Pick<PlanProgress, 'stepMax' | 'anyAnswered' | 'dinners'> & {
  /** Days with nothing chosen in the next seven, as said on the card: "today", "Sat". */
  toPlan: readonly string[];
  /** Whether anything still has to be bought for planned dinners, in any plan. */
  toBuy: boolean;
};

export type PlanAhead = { state: NextState; label: string; sub: string; /** The next step, or null when there isn't one. */ button: string | null; goTo: PlanStep };

export const ALL_PLANNED = 'The next 7 days are planned';

/** "3 days to plan: Thu, Sat, Sun" */
export function toPlanLine(toPlan: readonly string[]): string {
  return toPlan.length ? `${plural(toPlan.length, 'day', 'days')} to plan: ${toPlan.join(', ')}` : ALL_PLANNED;
}

/** Home's Plan ahead card (agreed: was "Next shop"): what's left to plan, and a button that says the next step. */
export function planAhead({ stepMax, anyAnswered, dinners, toPlan, toBuy }: PlanAheadInput): PlanAhead {
  const say = (state: NextState, button: string | null, goTo: PlanStep, sub = toPlanLine(toPlan)): PlanAhead => ({ state, label: NEXT_LABEL[state], sub, button, goTo });
  if (toPlan.length) return stepMax >= 1 ? say('progress', `Plan ${plural(toPlan.length, 'day', 'days')}`, 1) : say(anyAnswered ? 'progress' : 'none', 'Check stock', 0);
  // Home's "Shop needed" opens the shop: one shopping button is enough (agreed).
  if (toBuy) return say('ready', null, 2);
  if (dinners) return say('progress', 'Finish shop', 2, 'Everything’s in. Finish the shop to set these days.');
  return say('done', null, 2);
}

export type SegmentState = 'done' | 'current' | 'todo';

/** The three bars on the Plan ahead card. */
export function stepSegments({ state, goTo }: Pick<PlanAhead, 'state' | 'goTo'>): { label: string; state: SegmentState }[] {
  return STEP_NAMES.map((label, i) => ({ label, state: state === 'done' || i < goTo ? 'done' : i === goTo && state !== 'none' ? 'current' : 'todo' }));
}

export type PlanAction = { label: string; disabled: boolean };

/**
 * The primary action for each step of planning ahead. A shop can be finished at any time once
 * something's ticked (agreed): what isn't stays on the list.
 */
export function planAction(p: PlanProgress): PlanAction {
  switch (p.step) {
    case 0:
      // Nothing to wait for: what isn't ticked as there counts as gone (agreed).
      return { label: 'Next: plan your days', disabled: false };
    case 1:
      return p.dinners ? { label: `Next: shop · ${plural(p.listCount, 'item', 'items')}`, disabled: false } : { label: 'Add a dinner first', disabled: true };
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

/** Hint above the plan days. */
export function planHint(planned: number): string {
  return planned ? 'Tap a day to change it.' : 'Tap a day to add a dinner, or start from your usual week.';
}

/** Planning ahead's place in the steps: "Step 2 of 3". */
export const stepLine = (step: PlanStep) => `Step ${step + 1} of ${STEP_NAMES.length}`;

/** The Plan tab's dot note while the plan is past the stock take, e.g. "in progress: Days". */
export function planDotNote(step: PlanStep): string | null {
  return step > 0 ? `in progress: ${STEP_NAMES[step]}` : null;
}
