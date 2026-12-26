/** Plan-step progress: Home's next-week card and the Plan tab's action bar. */
import { plural } from './format';
import type { PlanStep } from './types';

export const STEP_NAMES = ['Stock', 'Days', 'Shop', 'Gaps'] as const;

export type NextState = 'none' | 'progress' | 'ready' | 'done';

export const NEXT_LABEL: Record<NextState, string> = {
  none: 'Not started',
  progress: 'In progress',
  ready: 'Ready to shop',
  done: 'Completed',
};

export type PlanProgress = {
  step: PlanStep;
  /** The furthest step reached. */
  stepMax: PlanStep;
  /** Any stock-take answer given. */
  anyAnswered: boolean;
  /** Days with anything chosen, "No meal needed" included. */
  planned: number;
  /** Days in the plan. */
  days: number;
  /** Planned dinners (recipes, not "No meal needed"). */
  dinners: number;
  /** Stock items still to check. */
  open: number;
  listCount: number;
  ticked: number;
  /** Gap cards without a choice. */
  unresolved: number;
};

export type NextWeek = { state: NextState; label: string; sub: string; button: string; goTo: PlanStep };

/** Home's card for the plan being made. */
export function nextWeekStatus(p: PlanProgress): NextWeek {
  let r: Omit<NextWeek, 'label'>;
  if (p.stepMax >= 3) {
    r = {
      state: 'done',
      sub: p.unresolved ? `${plural(p.unresolved, 'dinner', 'dinners')} missing something` : `Shopped · ${plural(p.ticked, 'item', 'items')} got`,
      button: p.unresolved ? 'Sort gaps' : 'Finish',
      goTo: 3,
    };
  } else if (p.stepMax >= 2) {
    r = {
      state: 'ready',
      sub: p.ticked ? `${p.ticked} of ${p.listCount} got so far` : `${plural(p.listCount, 'item', 'items')} on the list`,
      button: p.ticked ? 'Continue' : 'Go shopping',
      goTo: 2,
    };
  } else if (p.stepMax >= 1 || p.anyAnswered || p.planned) {
    r = { state: 'progress', sub: p.step === 0 ? 'Stock take started' : `${p.planned} of ${p.days} days planned`, button: 'Continue', goTo: p.step };
  } else {
    r = { state: 'none', sub: 'Starts with a stock take', button: 'Start', goTo: 0 };
  }
  return { ...r, label: NEXT_LABEL[r.state] };
}

export type SegmentState = 'done' | 'current' | 'todo';

/** The four bars on Home's next-week card. Gaps counts as done once every gap is resolved. */
export function stepSegments(p: Pick<PlanProgress, 'stepMax' | 'unresolved'>, state: NextState): { label: string; state: SegmentState }[] {
  return STEP_NAMES.map((label, i) => {
    const done = i < p.stepMax || (i === 3 && p.stepMax >= 3 && !p.unresolved);
    const here = !done && i === p.stepMax && state !== 'none';
    return { label, state: done ? 'done' : here ? 'current' : 'todo' };
  });
}

export type PlanAction = { label: string; disabled: boolean; secondary?: string };

/** The Plan tab's primary action for each step, and its secondary on the stock take. */
export function planAction(p: PlanProgress): PlanAction {
  switch (p.step) {
    case 0:
      return p.open
        ? { label: `Next · ${p.open} to check`, disabled: true, secondary: 'Save' }
        : { label: 'Next: plan your days', disabled: false, secondary: 'Save' };
    case 1:
      return p.dinners ? { label: `Confirm · ${plural(p.listCount, 'item', 'items')}`, disabled: false } : { label: 'Add a dinner first', disabled: true };
    case 2: {
      const notGot = p.listCount - p.ticked;
      return { label: notGot ? `Finish shop · ${notGot} not got` : 'Finish shop', disabled: false };
    }
    case 3:
      return p.unresolved
        ? { label: `Sort ${plural(p.unresolved, 'dinner', 'dinners')} to finish`, disabled: true }
        : { label: 'Done · set the plan', disabled: false };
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

export const STEP_TITLES = ["What's at home?", 'Plan your days', 'Shop', 'Anything missing?'] as const;

/** Each step's label in the Plan step bar: "Step 2 of 4: Week, current". */
export function stepBarLabel(i: number, step: PlanStep, stepMax: PlanStep): string {
  const state = i === step ? 'current' : i <= stepMax ? 'done' : 'not started yet';
  return `Step ${i + 1} of 4: ${STEP_NAMES[i]}, ${state}`;
}

/** The Plan tab's dot note while the plan is past the stock take, e.g. "in progress: Week". */
export function planDotNote(step: PlanStep): string | null {
  return step > 0 ? `in progress: ${STEP_NAMES[step]}` : null;
}
