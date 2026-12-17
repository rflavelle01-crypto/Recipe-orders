# Milestone 6: Home and Tonight

Screenshots at 390 × 844, from the app running against local Supabase as a new household (Playwright, no console errors). Today in the run: Thursday 17 Dec.

| | |
|---|---|
| `01-home-new-household.png` | A new household: Tonight card "Nothing planned · Choose tonight’s dinner", Next week’s shop "Not started", the week so far at 0 / 0 |
| `02-tonight-picker.png` | Tapping the card: the picker "Tonight · Thursday 17 Dec" |
| `03-home-tonight-set.png` | Bolognese picked: this week starts, toast "Thursday: Spaghetti bolognese" with Undo |
| `04-home-top-up.png` | With chopped tomatoes and spinach missed in the shop (seeded): "1 ingredient missed in shop", Top-up list "2 to get", "For tonight and Sat" |
| `05-home-topped-up.png` | Spinach ticked, kept after a reload |
| `06-tonight.png` | Tonight: tags, "Not captured in the shop: Chopped tomatoes…", scaled ingredients with "Missed in shop", the method |
| `07-tonight-no-meal.png` | Swapped to "No meal needed": "No meal needed tonight." (then undone) |
| `08-finished-early.png` | Next week’s plan finished on Thursday: "Week of 21 Dec is set. Home shows it from Monday."; Home still shows tonight’s bolognese, and next week’s card moves on to 28 Dec–3 Jan |

## What's built

- **Home:**
  - eyebrow today's date, title "Home";
  - the dark Tonight card: dinner, time, "For N", "N ingredient(s) missed in shop"; "Ingredients and method →" opens Tonight; an empty night opens the picker; "No meal needed" reads "Set for tonight · Change" (agreed) and opens Tonight;
  - SHOPPING: the top-up list (missed items still needed from today on, "For tonight and Sat", pack size, "N to get" / "All got"), ticks saved; Next week’s shop: date range, status pill, Stock · Week · Shop · Gaps bars, one line and one button that opens the right Plan step;
  - KITCHEN: "Update stock take" with "5 items to check" / "4 items at home · 1 to check", opens the stock take;
  - THIS WEEK SO FAR: items used and dinners cooked, with bars;
  - the shared-planner section stays below (hidden in the preview).
- **Tonight:** "Tonight · Thursday 17 Dec", the dinner, time and "For 2 people" tags, the missed-in-shop notice, ingredients scaled to tonight's people with "Missed in shop" tags, the numbered method or "No method saved for this recipe yet.", "No meal needed tonight.", "Nothing planned for tonight.", and "Swap tonight’s dinner" / "Choose tonight’s dinner".
- **Tonight's picker:** the shared picker, titled "Tonight · Thursday 17 Dec", recipes in order. Picking shows "Thursday: X" with Undo. "+ Add a new recipe for Thursday" goes to Recipes; once saved the recipe is tonight's dinner, "Saved and put on Thursday", and you're back on Tonight.
- **Which week (agreed):** Home and Tonight show the finished week that starts this Monday. A plan finished early waits for its Monday. With none, "Nothing planned"; choosing tonight's dinner starts an empty week for this Monday.
- **Database:** `supabase/migrations/20261218000000_current_week.sql`: missed items keep their order; `start_current_week(monday)`. Tests in `supabase/tests/current_week.test.sql` (12).
- **Analytics:** `home_tonight_opened`, `topup_item_ticked {ticked}`, `next_shop_cta_tapped {status}`, `day_meal_set` / `no_meal_set` with `source: tonight`.
- **Preview:** starts part-way through a week as the prototype does (this week is the usual week, coconut milk missed), kept on the device.

## Approved (17 Dec)

- The finish toast for a week finished before its Monday: "Week of 21 Dec is set. Home shows it from Monday." (the prototype's "Home now shows it." would be untrue until Monday).
- New: "We couldn’t load this week. Check your connection and try again." with "Try again".
- The Tonight card's screen-reader label on a night without a dinner says what a tap does, rather than "Open ingredients and method".

The Usual tab, still a placeholder, goes in milestone 8.

## Checks

- `npm test`: 327 pass (15 new for Home and Tonight). Typecheck and lint clean.
- `npx supabase test db`: 117 pass (6 files).
- Playwright walkthrough against local Supabase (above), and the preview build: offline, no outside requests, a swap kept after reopening.
