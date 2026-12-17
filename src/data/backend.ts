import type { Catalogue, CurrentWeek, ImportFailure, RawRecipe, Day, Draft, GapChoice, PlanWeek, Recipe, Regular, StockAnswer, StockSeed } from '@/domain';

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

/** A photo picked for import, ready to upload (a JPEG at most 1600 px wide). */
export type Photo = { uri: string; mimeType: 'image/jpeg' };

/** Why an import didn't work; the app says so and offers to try again. */
export class ImportError extends Error {
  constructor(readonly reason: ImportFailure) {
    super(reason);
  }
}

/** A finished week being lived: what Home and Tonight show. */
export type CurrentData = {
  weekId: string;
  /** Its Monday, as an ISO date. */
  weekStart: string;
  week: CurrentWeek;
};

/** Where the household's data lives: Supabase, or local sample data in preview mode. */
export interface Backend {
  loadKitchen(): Promise<KitchenData>;
  /** Saves a draft (new or existing) and returns the saved recipe. */
  saveRecipe(draft: Draft): Promise<Recipe>;

  /** "Paste a link": the recipe on that page, or an ImportError. Nothing is saved. */
  importLink(url: string): Promise<RawRecipe>;
  /** "Photo of a cookbook page": the recipe read from it, or an ImportError. The photo isn't kept. */
  importPhoto(photo: Photo): Promise<RawRecipe>;

  /** The plan week, created the first time it's asked for. */
  loadPlan(): Promise<PlanData>;
  setDays(weekId: string, days: { weekday: number; day: Day }[]): Promise<void>;
  setAnswer(weekId: string, k: string, value: StockAnswer | null): Promise<void>;
  /** A stock-take item added by hand (marked Have). */
  addStock(weekId: string, item: StockSeed): Promise<void>;
  setRegular(weekId: string, k: string, on: boolean): Promise<void>;
  setStep(weekId: string, step: number, stepMax: number): Promise<void>;
  /** A shop-list tick: an ingredient key, or `rg_<regular>`. */
  setTick(weekId: string, key: string, ticked: boolean): Promise<void>;
  /** A gap card's choice for a weekday, or null to clear it. */
  setFix(weekId: string, weekday: number, choice: GapChoice | null): Promise<void>;
  /**
   * "Done · set this week": the plan becomes the current week, with its missed-in-shop items,
   * and a fresh plan starts with the carried-over items and the leftovers as its stock take.
   */
  finishPlan(weekId: string, done: FinishedPlan): Promise<void>;

  /**
   * The finished week that starts on `monday` (ISO date), or null. A plan finished early
   * waits until its Monday, so Home keeps showing the week you're in.
   */
  loadCurrent(monday: string): Promise<CurrentData | null>;
  /**
   * Choosing tonight's dinner with no finished week this Monday: starts an empty one.
   * Null if the plan week starts this Monday (it's finished from the Plan tab).
   */
  startCurrent(monday: string): Promise<CurrentData | null>;
  /** Tonight's picker: a day of the current week. */
  setCurrentDay(weekId: string, weekday: number, day: Day): Promise<void>;
  /** Home's top-up list: a missed item bought (or unticked). */
  setTopped(weekId: string, k: string, on: boolean): Promise<void>;
}

export type FinishedPlan = { missed: string[]; carry: string[]; stock: StockSeed[] };
