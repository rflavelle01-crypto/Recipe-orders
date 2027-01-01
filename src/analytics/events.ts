/**
 * Every analytics event and its properties. The single source of truth:
 * docs/analytics.md mirrors this file.
 *
 * Properties are numbers, booleans or fixed string values only. No recipe
 * text, free-text names, URLs or other personal data, ever.
 */
export type TabId = 'home' | 'stock' | 'plan' | 'shop' | 'setup';
export type PlanAheadStatus = 'not_started' | 'in_progress';
export type MealSource = 'plan' | 'tonight' | 'home';
export type ShopMode = 'store' | 'online';
export type ImportMethod = 'link' | 'photo' | 'manual';
export type ImportFailure = 'invalid_url' | 'fetch_failed' | 'no_recipe_found' | 'unreadable_photo' | 'timeout' | 'daily_limit' | 'unknown';

/** What a search for ideas online was for. again: "Try again". */
export type IdeasKind = 'like' | 'new' | 'typed' | 'stock' | 'again';
/** Why a search for ideas online failed. */
export type IdeasFailure = 'nothing_found' | 'timeout' | 'not_set_up' | 'no_credit' | 'search_off' | 'busy' | 'daily_limit' | 'unknown';
/** use_up: Home's "Use it up". web: one found by searching online. */
export type SuggestionKind = 'use_up' | 'web';

type None = Record<string, never>;

export type EventMap = {
  // Navigation
  tab_viewed: { tab: TabId };
  // Home
  home_tonight_opened: None;
  home_plan_opened: None;
  coming_up_opened: { days_ahead: number };
  shop_needed_opened: { items: number };
  topup_item_ticked: { ticked: boolean };
  plan_ahead_tapped: { status: PlanAheadStatus; starts_in: number };
  // Stock take
  stock_take_started: None;
  stock_item_marked: { value: 'have' | 'gone' };
  stock_item_added: None;
  stock_use_by_shown: { items: number };
  stock_take_completed: { have: number; gone: number };
  // Planning
  usual_week_loaded: { days: number };
  day_meal_set: { source: MealSource; weekday: number };
  day_cleared: { source: MealSource; weekday: number };
  no_meal_set: { source: MealSource; weekday: number };
  serves_changed: { serves: number };
  regular_toggled: { on: boolean };
  unused_stock_warning_shown: { count: number };
  /** Plan ahead's "Done": nothing left to buy. */
  planning_done: None;
  week_confirmed: { dinners: number; items: number };
  // Plan dates and shopped days (milestone 10)
  plan_dates_changed: { days: number; starts_in: number };
  shopped_day_changed: { where: 'plan' | 'home'; freed: number; top_up: number };
  // Clearing a shopped day, and swapping two days
  clear_shopped_warned: { items: number };
  clear_shopped_chosen: { choice: 'move' | 'other' | 'clear' };
  days_swapped: { from: 'swap' | 'clear'; moved: boolean };
  // Dinner ideas online (milestone 14)
  ideas_searched: { have: number; wish: boolean; kind: IdeasKind };
  ideas_shown: { count: number };
  ideas_failed: { reason: IdeasFailure };
  idea_chosen: { position: number };
  // Dinner suggestions (milestone 18)
  suggestion_opened: { kind: SuggestionKind; from: 'home' | 'plan' };
  suggestion_explored: { kind: SuggestionKind; from: 'home' | 'plan' };
  suggestion_added: { kind: SuggestionKind; from: 'home' | 'plan' };
  ideas_opened: None;
  ingredient_created: { aisle: string; unit: string };
  ideas_site_opened: { site: 'google' | 'bbc_good_food' };
  feature_requested: { feature: 'online_ideas' | 'cookbook_photo' };
  recipe_rated: { rating: 'favourite' | 'not_again' | 'none'; from: 'tonight' | 'recipe' };
  use_by_prompt_shown: { items: number };
  use_by_prompt_closed: { items: number; dated: number };
  use_by_set: { set: boolean };
  // Live stock and Cooked (milestone 13)
  stock_qty_changed: { up: boolean };
  dinner_cooked: { weekday: number };
  dinner_uncooked: { weekday: number };
  // My setup (milestone 12)
  household_item_saved: { is_new: boolean; on: boolean };
  household_item_deleted: None;
  usual_day_set: { weekday: number; cleared: boolean };
  // Hand over the shop (milestone 11)
  shop_handed_over: { items: number; method: 'share' | 'copy' };
  handover_opened: { from: 'home' | 'link' };
  handover_banner_shown: { kind: 'ready' | 'done' };
  // Shop
  shop_started: { mode: ShopMode };
  shop_item_ticked: { ticked: boolean };
  shop_finished: { got: number; not_got: number };
  /** Asked first: most of the list isn't got. */
  finish_shop_warned: { not_got: number };
  buy_first_shown: { items: number };
  plan_finished: { dinners: number; missed: number; carried: number };
  // Recipes
  recipe_import_started: { method: ImportMethod };
  recipe_import_succeeded: { method: ImportMethod; ingredients: number; unmatched: number };
  recipe_import_failed: { method: ImportMethod; reason: ImportFailure };
  recipe_saved: { is_new: boolean; ingredients: number; steps: number };
  recipe_discarded: { is_new: boolean };
  unsaved_prompt_shown: None;
  // Undo
  undo_used: None;
  // Sharing the planner
  /** A new email with no invite asked to sign in. */
  sign_up_refused: None;
  invite_opened: None;
  invite_link_copied: { method: 'copy' | 'share' };
  invite_link_reset: None;
  join_page_viewed: { status: 'valid' | 'expired' | 'used' | 'full' | 'invalid' | 'member' };
  invite_accepted: { had_own_planner: boolean };
  invite_accept_failed: { reason: 'invite_invalid' | 'invite_used' | 'invite_expired' | 'planner_full' | 'already_shared' | 'unknown' };
  member_removed: None;
  member_left: None;

  // Without signal (milestone 8)
  offline_copy_shown: { view: 'kitchen' | 'plan' | 'current' };
  offline_ticks_sent: { count: number };
};

export type EventName = keyof EventMap;

/** Funnel: stock_take_started → week_confirmed → shop_started → shop_finished → plan_finished */
export const FUNNEL: EventName[] = ['stock_take_started', 'week_confirmed', 'shop_started', 'shop_finished', 'plan_finished'];
