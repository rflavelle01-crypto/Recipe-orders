# Analytics

PostHog, EU cloud (`https://eu.i.posthog.com`). Source of truth for event names and properties: `src/analytics/events.ts`. This page mirrors it.

## Rules

- **One module.** All tracking goes through `track()` in `src/analytics`. Nothing else imports PostHog.
- **No personal data.** Properties are numbers, booleans or fixed lower-case values only: no recipe text, free-text names, emails or URLs. `sanitise()` enforces it (throws in development, drops the property in production). On web, URL properties PostHog adds itself (`$current_url`, `$pathname`, `$referrer`…) are stripped in `before_send`.
- **Consent on web.** Analytics start only after the user taps Allow on the consent banner. "No thanks" keeps them off. The choice is stored on the device. On iOS they start with the app.
- **Nothing else captured.** Autocapture, page views, page leaves and session recording are off. No person profiles.
- **Done means measured.** A feature isn't done until its events fire, with a test that checks them (use `onTrack()` to observe events in tests).
- **No key, no network.** Without `EXPO_PUBLIC_POSTHOG_KEY`, events are logged to the console in development and sent nowhere.

PostHog project settings to set once: data region EU; "Discard client IP data" on.

## Events

| Area | Event | Properties |
|---|---|---|
| Navigation | `tab_viewed` | `tab`: home, stock, plan, shop, setup (milestone 12; was home, tonight, plan, recipes, usual) |
| Home | `home_tonight_opened` | |
| | `home_plan_opened` | ("Open plan" under Coming up) |
| | `coming_up_opened` | `days_ahead` (a Coming up dinner, opened in Plan) |
| | `shop_needed_opened` | `items` to buy ("Shop needed for planned dinners") |
| | `topup_item_ticked` | `ticked` |
| | `plan_ahead_tapped` | `status`: not_started, in_progress; `starts_in`: days until the next date to plan (was `next_shop_cta_tapped`) |
| Stock take | `stock_take_started` | |
| | `stock_item_marked` | `value`: have, gone |
| | `stock_item_added` | |
| | `stock_take_completed` | `have`, `gone` (not ticked counts as gone) |
| | `stock_use_by_shown` | `items` with a use-by date |
| Planning | `usual_week_loaded` | `days` filled |
| | `day_meal_set` | `source`: plan, tonight, home; `weekday` 0–6 (Monday first) |
| | `day_cleared` | `source`; `weekday` ("Not decided yet") |
| | `no_meal_set` | `source`; `weekday` |
| | `serves_changed` | `serves` |
| | `regular_toggled` | `on` |
| | `unused_stock_warning_shown` | `count` |
| | `planning_done` | ("Done" on Plan in Plan ahead, when there's nothing left to buy) |
| | `week_confirmed` | `dinners`, `items` (Next from the plan, in Plan ahead; nothing is confirmed since milestone 17) |
| Shop | `shop_started` | `mode`: store, online. First tick, Send to shopper, or Next from the plan |
| | `shop_item_ticked` | `ticked` |
| | `shop_finished` | `got`, `not_got` |
| | `finish_shop_warned` | `not_got` (asked first, when most of the list isn't got) |
| | `buy_first_shown` | `items` needed for tonight or tomorrow |
| Plan dates (milestone 10) | `plan_dates_changed` | `days`: 1–21, `starts_in`: days from today |
| | `shopped_day_changed` | `where`: plan, home; `freed`, `top_up`: counts |
| Clearing a shopped day | `clear_shopped_warned` | `items` already bought |
| | `clear_shopped_chosen` | `choice`: move, other, clear |
| Swapping days | `days_swapped` | `from`: swap, clear; `moved`: the other day was empty |
| Hand over the shop (milestone 11) | `shop_handed_over` | `items`, `method`: share, copy |
| | `handover_opened` | `from`: home, link |
| | `handover_banner_shown` | `kind`: ready (shopper), done (planner) |
| Dinner suggestions (milestone 18) | `suggestion_opened` | `kind`: use_up, web; `from`: home, plan |
| | `suggestion_explored` | `kind`, `from` ("Explore…" tapped) |
| | `suggestion_added` | `kind`, `from` (put on a day) |
| | `ideas_opened` | (the ideas sheet, from the dinner picker or Use it up) |
| | `use_by_set` | `set`: a date, or cleared |
| | `ingredient_created` | `aisle`: fruit_veg, meat_fish, bakery, dairy_eggs, cupboard, `unit`: each, g, ml (one of your own; never its name) |
| | `ideas_site_opened` | `site`: google, bbc_good_food |
| | `feature_requested` | `feature`: online_ideas, cookbook_photo (coming soon) |
| Dinner ideas online (milestone 14, off for now) | `ideas_searched` | `have`: count of ingredient names, `wish`: asked for something or not, `kind`: like, new, typed, stock, again |
| | `ideas_shown` | `count` |
| | `ideas_failed` | `reason`: nothing_found, timeout, not_set_up, no_credit, search_off, busy, daily_limit, unknown |
| | `idea_chosen` | `position` in the list |
| Live stock and Cooked (milestone 13) | `stock_qty_changed` | `up`: more or less than before |
| | `dinner_cooked` | `weekday` |
| | `dinner_uncooked` | `weekday` (Undo) |
| Ratings and use-by dates | `recipe_rated` | `rating`: favourite, not_again, none; `from`: tonight, recipe |
| | `use_by_prompt_shown` | `items`: fresh food left over after a shop |
| | `use_by_prompt_closed` | `items`, `dated`: how many were given a date |
| My setup (milestone 12) | `household_item_saved` | `is_new`, `on` |
| | `household_item_deleted` | |
| | `usual_day_set` | `weekday`: 0–6, `cleared` |
| Finishing | `plan_finished` | `dinners`, `missed`, `carried` |
| Recipes | `recipe_import_started` | `method`: link, photo, manual |
| | `recipe_import_succeeded` | `method`, `ingredients`, `unmatched` |
| | `recipe_import_failed` | `method`, `reason`: invalid_url, fetch_failed, no_recipe_found, unreadable_photo, timeout, daily_limit, unknown |
| Without signal | `offline_copy_shown` | `view`: kitchen, plan, current (opened from the copy on the device) |
| | `offline_ticks_sent` | `count`: ticks made without signal, sent once it was back |
| | `recipe_saved` | `is_new`, `ingredients`, `steps` |
| | `recipe_discarded` | `is_new` |
| | `unsaved_prompt_shown` | |
| Undo | `undo_used` | |
| Sharing | `invite_opened` | |
| | `sign_up_refused` | (an email with no account and no live invite) |
| | `invite_link_copied` | `method`: copy, share |
| | `invite_link_reset` | |
| | `join_page_viewed` | `status`: valid, expired, used, full, invalid, member |
| | `invite_accepted` | `had_own_planner` |
| | `invite_accept_failed` | `reason`: invite_invalid, invite_used, invite_expired, planner_full, already_shared, unknown |
| | `member_removed` | |
| | `member_left` | |

Properties beyond the brief (`weekday`, counts on `plan_finished`, `recipe_saved` and import events, `have`/`gone`, `ticked`, `on`) are IDs and counts only.

## Funnels

- Weekly loop (Plan ahead from Home; from the tabs `week_confirmed` is skipped): `stock_take_started → week_confirmed → shop_started → shop_finished → plan_finished`
- Sharing: `invite_opened → invite_link_copied → join_page_viewed → invite_accepted`
