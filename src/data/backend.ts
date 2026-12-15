import type { Catalogue, Day, Draft, PlanWeek, Recipe, Regular, StockAnswer, StockSeed } from '@/domain';

export type KitchenData = { cat: Catalogue; recipes: Recipe[] };

/** The week being planned, with what it needs from the household. */
export type PlanData = {
  weekId: string;
  /** The plan week's Monday, as an ISO date. */
  weekStart: string;
  regulars: Regular[];
  /** The usual week, Monday first. */
  usual: Day[];
  week: PlanWeek;
};

/** Where the household's data lives: Supabase, or local sample data in preview mode. */
export interface Backend {
  loadKitchen(): Promise<KitchenData>;
  /** Saves a draft (new or existing) and returns the saved recipe. */
  saveRecipe(draft: Draft): Promise<Recipe>;

  /** The plan week, created the first time it's asked for. */
  loadPlan(): Promise<PlanData>;
  setDays(weekId: string, days: { weekday: number; day: Day }[]): Promise<void>;
  setAnswer(weekId: string, k: string, value: StockAnswer | null): Promise<void>;
  /** A stock-take item added by hand (marked Have). */
  addStock(weekId: string, item: StockSeed): Promise<void>;
  setRegular(weekId: string, k: string, on: boolean): Promise<void>;
  setStep(weekId: string, step: number, stepMax: number): Promise<void>;
}
