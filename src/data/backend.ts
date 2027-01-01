import type { IdeasFailure } from '@/analytics/events';
import type { Catalogue, CatalogueItem, CurrentWeek, DayChange, ImportFailure, RawRecipe, Day, Draft, PlanWeek, Rating, Recipe, Regular, StockAnswer, StockSeed } from '@/domain';

export type KitchenData = { cat: Catalogue; recipes: Recipe[] };

/** The plan being made, with what it needs from the household. Its days run from `weekStart`. */
export type PlanData = {
  weekId: string;
  /** The plan's first day, as an ISO date. */
  weekStart: string;
  regulars: Regular[];
  /** The usual week, Monday first. */
  usual: Day[];
  week: PlanWeek;
  /** "Send to shopper" (milestone 11): who handed the shop over, and who finished it. User ids. */
  handover?: Handover;
};

export type Handover = { by: string | null; doneBy: string | null };

/** A day of a finished plan, for the Plan calendar. Where finished plans overlap, the one finished last. */
export type ConfirmedDay = { date: string; weekId: string; index: number; day: Day };

/** A photo picked for import, ready to upload (a JPEG at most 1600 px wide). */
export type Photo = { uri: string; mimeType: 'image/jpeg' };

/** Why an import didn't work; the app says so and offers to try again. */
export class ImportError extends Error {
  constructor(readonly reason: ImportFailure) {
    super(reason);
  }
}

/** A finished plan being lived: what Home and Tonight show. */
export type CurrentData = {
  weekId: string;
  /** Its first day, as an ISO date. */
  weekStart: string;
  week: CurrentWeek;
  /** Who handed its shop over and who finished it, and the date (ISO) that was. */
  handover?: Handover;
  finished?: string;
};

/** Dinner ideas online (milestone 14): a recipe page found for what's at home. */
export type Idea = { name: string; url: string; site: string; minutes: number | null; uses: string[] };
export type { IdeasFailure };
export class IdeasError extends Error {
  /** `code`: an HTTP status or where it went wrong, when there's nothing better to say. */
  constructor(
    readonly reason: IdeasFailure,
    readonly code?: number | string,
  ) {
    super(reason);
  }
}

/** Coming soon, and can be asked for. */
export type Feature = 'online_ideas' | 'cookbook_photo';

/** Where the household's data lives: Supabase, or local sample data in preview mode. */
export interface Backend {
  loadKitchen(): Promise<KitchenData>;
  /** Saves a draft (new or existing) and returns the saved recipe. */
  saveRecipe(draft: Draft): Promise<Recipe>;
  /** An ingredient of your household's own, for its list. One added before comes back as it was. */
  addIngredient(item: CatalogueItem): Promise<{ k: string; item: CatalogueItem }>;
  /** Favourite, Not again, or neither. */
  setRating(id: string, rating: Rating | null): Promise<void>;

  /** "Paste a link": the recipe on that page, or an ImportError. Nothing is saved. */
  importLink(url: string): Promise<RawRecipe>;
  /** Dinner ideas online: recipe pages using what's at home (ingredient names only), or an IdeasError. */
  findIdeas(have: string[], wish: string): Promise<Idea[]>;
  /** What you've asked for that's coming soon. */
  requestedFeatures(): Promise<Feature[]>;
  /** Asks for it. Asking twice is fine. */
  requestFeature(feature: Feature): Promise<void>;
  /** "Photo of a cookbook page": the recipe read from it, or an ImportError. The photo isn't kept. */
  importPhoto(photo: Photo): Promise<RawRecipe>;

  /** The plan week, created the first time it's asked for. */
  loadPlan(): Promise<PlanData>;
  /** Days by index from the plan's first day. What was bought for a day isn't changed here. */
  setDays(weekId: string, days: { weekday: number; day: Day }[]): Promise<void>;
  /**
   * The plan's dates: from `start` (ISO, today or later), 1 to 21 days. Days keep their dates;
   * new dates take a finished plan's dinner as already bought, or start empty.
   */
  setDates(weekId: string, start: string, count: number): Promise<void>;
  setAnswer(weekId: string, k: string, value: StockAnswer | null): Promise<void>;
  /** A stock-take item added by hand (marked Have). */
  addStock(weekId: string, item: StockSeed): Promise<void>;
  /** Live stock (milestone 13): how much of something is left. */
  setStockQty(weekId: string, k: string, q: number): Promise<void>;
  /** Its use-by date, or null for none (milestone 18). */
  setStockUseBy(weekId: string, k: string, useBy: string | null): Promise<void>;
  setRegular(weekId: string, k: string, on: boolean): Promise<void>;
  setStep(weekId: string, step: number, stepMax: number): Promise<void>;
  /** A shop-list tick: an ingredient key, or `rg_<regular>`. */
  setTick(weekId: string, key: string, ticked: boolean): Promise<void>;
  /**
   * "Finish shop": the plan is finished, with the items its dinners still wait for, and a fresh
   * plan starts with anything carried over and the leftovers as its stock take.
   */
  finishPlan(weekId: string, done: FinishedPlan): Promise<void>;
  /** "Send to shopper", or the shop finished after one was handed over. */
  handOver(weekId: string, event: 'handed_over' | 'shop_done'): Promise<void>;

  /**
   * The finished plan that covers `today` (ISO date), or null. Where finished plans overlap, the
   * one finished last. A plan finished early waits for its first day.
   */
  loadCurrent(today: string): Promise<CurrentData | null>;
  /** Finished plans not over by `today`, in the order they were finished: for shopping ahead (milestone 16). */
  loadAhead(today: string): Promise<CurrentData[]>;
  /**
   * Choosing tonight's dinner when no finished plan covers today: starts a one-day plan for it.
   * Null if the plan being made covers today (it's finished from the Plan tab).
   */
  startCurrent(today: string): Promise<CurrentData | null>;
  /**
   * Changes a day of a finished plan (today or later): the day, the next stock take and the
   * top-up list, as `change` works out (spec section 6). `drop`: top-up items to take off (Undo).
   */
  changeDay(weekId: string, index: number, day: Day, change: DayChange): Promise<void>;
  /** The Plan calendar: finished plans' days from `from` to `to` (ISO dates). */
  loadCalendar(from: string, to: string): Promise<ConfirmedDay[]>;

  /** My setup: a household item, new (no `k`) or changed. Returns it saved. */
  saveRegular(item: Omit<Regular, 'k'> & { k?: string }): Promise<Regular>;
  deleteRegular(k: string): Promise<void>;
  /** My setup: a weekday's usual dinner (0 = Monday), or null to clear it. */
  setUsualDay(weekday: number, day: Day | null): Promise<void>;

  /** Tonight's Cooked button (milestone 13): a dinner made, or not after all. */
  setCooked(weekId: string, index: number, on: boolean): Promise<void>;

  /** Home's top-up list: a missed item bought (or unticked). */
  setTopped(weekId: string, k: string, on: boolean): Promise<void>;
}

export type FinishedPlan = { missed: string[]; carry: string[]; stock: StockSeed[] };
