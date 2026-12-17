# Milestone 4: Plan steps 1–2

Screenshots at 390 × 844, from the app running against local Supabase as a new household (Playwright, no console errors). Today in the run: Tuesday 15 Dec, so the plan is for the week of 21 Dec.

| | |
|---|---|
| `01-stock-take-first-week.png` | First plan: "Planning 21 Dec · step 1 of 4", step bar, nothing to check yet |
| `02-add-to-stock-take.png` | "+ Add something else you have" → "Add to stock take" sheet, searched "hal" |
| `03-stock-take-with-item.png` | Halloumi added: "225g · Added by you", marked Have; "All checked"; Save + "Next: plan the week" |
| `04-saved-toast-home.png` | Save → Home with the toast "Stock take saved" |
| `05-week-empty.png` | Step 2 starts empty: dashed days, "Add a dinner first" (disabled) |
| `06-picker.png` | Picker for "Tuesday 22 Dec": search, "No meal needed", Halloumi wraps first ("Uses halloumi from home") |
| `07-picked-toast-unused.png` | "Tuesday: Chicken fajitas" with Undo; unused-stock warning for Halloumi; "Confirm week · 9 items" |
| `08-usual-week-undo.png` | Load usual week over a planned day: "Usual week loaded" with Undo |
| `09-week-regulars.png` | Sunday stepped up to 5 people; Regulars with toilet roll ticked; "Confirm week · 27 items" |
| `10-new-recipe-for-friday.png` | Picker → "+ Add a new recipe for Friday" → Write your own |
| `11-saved-and-put-on-friday.png` | Saved: back on the plan with "Saved and put on Friday", Friday is Halloumi traybake |
| `12-recipes-week-tags-plan-dot.png` | Recipes rows tagged with their days; the Plan tab dot ("Plan, in progress: Week") |
| `13-confirmed-shop-next.png` | After a reload (everything kept), Confirm week → Shop (built in milestone 5) |

## What's built

- **Plan tab:**
  - header "Planning 21 Dec · step N of 4" with the step titles;
  - the Stock · Week · Shop · Gaps bar: tap back to any step reached;
  - the action bar for steps 1 and 2.
- **Step 1, stock take:**
  - Have / Gone, tap again to clear;
  - "N to check" / "All checked";
  - "+ Add something else you have" (one pack, "Added by you", Have);
  - the carried-over notice (fills in with milestone 5's "Buy later");
  - Save → Home with "Stock take saved";
  - "Next · N to check" until everything is answered.
- **Step 2, plan the week:**
  - empty start, "Load usual week" (Undo only when it replaces something);
  - day cards: dashed when empty, amber for "No meal needed", "Uses X from home";
  - people stepper 1–8;
  - unused-stock warning;
  - Regulars;
  - "Confirm week · N items" / "Add a dinner first".
- **Meal picker:**
  - search;
  - "No meal needed" (hidden when already set);
  - recipes using unused stock first;
  - the day's current meal hidden;
  - "No recipes match “…”.";
  - toast "Tuesday: Chicken fajitas" with Undo;
  - "+ Add a new recipe for Tuesday" → Recipes → saved straight onto that day ("Saved and put on Tuesday").
- **Elsewhere:**
  - the Plan tab dot from step 2 ("in progress: Week");
  - recipe rows tagged with their days in the plan.
- **Which week:** the week after the current one, or next week for a new household (agreed). Home and Tonight say "Nothing planned" until a plan is finished; those screens arrive in milestone 6.
- **Stock-take seed (agreed):** leftovers from the week before: what was at home or bought, less what its dinners use. Built and tested as `leftoverStock()` in `src/domain/leftovers.ts`. It runs when a plan is finished (milestone 5), which creates the next plan with these rows. A new household's first plan starts empty.
- **Database:**
  - `ensure_plan_week(p_stock)` creates the plan week once: next Monday (or the Monday after the current week), seven empty days, regulars at their defaults, and the leftover rows;
  - after that the app writes days, answers, regulars and the step directly, under the existing household RLS;
  - `stock_items.position` keeps the seed order;
  - 19 new pgTAP tests (89 in all).
- **Events:**
  - `stock_take_started`, `stock_item_marked {value}`, `stock_item_added`, `stock_take_saved {open_count}`, `stock_take_completed {have, gone}`;
  - `day_meal_set` / `no_meal_set {source: plan, weekday}`, `serves_changed {serves}`, `usual_week_loaded {replaced}`;
  - `regular_toggled {on}`, `unused_stock_warning_shown {count}`, `week_confirmed {dinners, items}`;
  - `undo_used` (from the toast).
- **Preview:** the sample-data preview has a plan too. It starts from the prototype's five sample leftovers and is kept on the device.

## Checks

- `npm test`: 304 tests pass (25 new).
- `npx tsc --noEmit` and `npm run lint`: clean.
- `npx supabase test db`: 89 tests pass.
- Playwright walkthrough above: no console errors.

## Not in this milestone

- Shop and Gaps (steps 3–4) and finishing the plan: milestone 5.
- Home and Tonight: milestone 6. The Tonight picker ("Tonight · Tuesday 15 Dec") reuses this picker then.
- Live updates when both people edit the plan at once: each person's changes are saved, but the other sees them on their next load.
