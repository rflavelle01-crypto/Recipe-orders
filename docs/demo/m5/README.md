# Milestone 5: Plan steps 3–4 and finishing the plan

Screenshots at 390 × 844, from the app running against local Supabase as a new household (Playwright, no console errors). Today in the run: Thursday 17 Dec; the plan is for the week of 21 Dec.

| | |
|---|---|
| `01-shop.png` | Shop: In store / Online "Coming soon", "0 of 26 got", the hint, Fruit & veg first; "Finish shop · 26 not got" |
| `02-online-coming-soon.png` | Tapping Online: toast "Online ordering is coming soon" |
| `03-shop-ticked.png` | Everything ticked except coconut milk and limes: ticked rows struck through |
| `04-gaps.png` | "Anything missing?": three dinner cards, "Sort 3 dinners to finish" |
| `05-swap-picker.png` | Swap meal: "Meals that need nothing you're missing are listed first.", "Uses only what you’ve got" |
| `06-gaps-resolved.png` | Swapped in (bolognese), Buy later (Thai curry), Cook without (salmon); "Done · set this week" |
| `06b-after-reload.png` | After a reload: ticks and choices kept |
| `07-finished-home.png` | Done: Home with "Week of 21 Dec is set. Home now shows it." |
| `08-next-plan-stock-take.png` | The next plan, week of 28 Dec: 14 leftovers to check ("600g · Left after Salmon & potato traybake"), coconut milk and limes carried over |

## What's built

- **Step 3, shop:**
  - mode buttons: In store (selected), Online (greyed out, tapping says it's coming);
  - "N of M got" with a bar, read out as it changes;
  - the list by aisle (Fruit & veg … Cupboard, Regulars) with round checkboxes, everything unticked to start;
  - "Nothing to buy. Everything this week needs is already at home." for an empty list;
  - "Finish shop · N not got" / "Finish shop".
- **Step 4, gaps:**
  - a card per dinner needing something not ticked: day and date, dinner, "Missing: …";
  - Swap meal / Buy later / Cook without; tap a choice again to clear it; resolved cards show their status;
  - Swap meal opens the picker in fix mode (meals using only what you've got first); the card stays, "Swapped in. Nothing missing now."; Undo puts back the dinner and the card;
  - "+ Add a new recipe" from that picker also counts as a swap;
  - "Every recipe is covered" when nothing's missing; the footer "Once you’re done, Home shows this week from Mon 21 Dec.";
  - "Sort N dinners to finish" (disabled) until every card is resolved.
- **Done · set this week:**
  - the plan becomes the current week, with its missed-in-shop items (for Home's top-up list and Tonight's flags in milestone 6);
  - a fresh plan starts for the week after: an empty week, regulars back to defaults, "Buy later" items carried over ("Carried over: Coconut milk and Limes. Already on the list."), and the stock take seeded with the leftovers (the rule you chose);
  - toast "Week of 21 Dec is set. Home now shows it." and Home.
- **Database:**
  - `finish_plan_week()` does all of that in one transaction;
  - ticks and gap choices are saved as you go (`shopping_ticks`, `gap_resolutions`), so both people see the same shop after a reload;
  - 16 new pgTAP tests (105 in all).
- **Events:**
  - `shop_started {mode}`, `shop_item_ticked {ticked}`, `online_coming_soon_tapped`, `shop_finished {got, not_got}`;
  - `gap_resolved {choice}`, `day_meal_set {source: gap}`;
  - `plan_finished {dinners, missed, carried}`.

## Fixed along the way

- **Disabled buttons weren't announced on web** (since milestone 1). React Native Web's pressable overwrote our `aria-disabled`, so buttons like "Next · 5 to check" looked greyed out but screen readers called them ordinary buttons. The shared button now sets the attribute itself: disabled buttons are announced, stay focusable, and do nothing when pressed. "Online · Coming soon" is announced as unavailable and still says it's coming when tapped, as in the prototype.

## Checks

- `npm test`: 312 tests pass (8 new).
- `npx tsc --noEmit` and `npm run lint`: clean.
- `npx supabase test db`: 105 tests pass.
- Playwright walkthrough above: no console errors. The milestone 4 walkthrough was rerun too: it still passes.

## Worth knowing

- Swapping a dinner can leave another one short, because the list always follows the dinners (prototype behaviour). In the run, swapping fajitas would have needed more soured cream; that dinner gets its own card.
- Leftovers are worked out when you tap "Done", so the stock take lists what the week should leave, not what it did. That's what the Have / Gone check is for.

## Not in this milestone

- Home and Tonight showing the current week, the top-up list and "missed in shop" flags: milestone 6. Until then Home is still the placeholder, so the finish toast's "Home now shows it" comes true in milestone 6.
- Ticking the shop list offline: milestone 8.
