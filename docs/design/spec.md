# Meal planner: product spec (v1)

The design source is [`meal-planner-design.dc.html`](./meal-planner-design.dc.html), a clickable prototype. It's **reference, not production code**:

- the markup gives layout, copy and styling;
- `renderVals()` in its `<script>` gives the exact behaviour.

When this spec and the prototype disagree on behaviour, the prototype wins, and the difference is raised with the product owner. Check the prototype before building or changing any screen.

---

## 1. Product principles (non-negotiable)

- **Keep it simple. No unnecessary features.** Build only what the design shows. If something seems missing, suggest it; don't build it.
- **No "select all" or "tick all" shortcuts** anywhere.
- **One primary action per screen.** It sits in a bottom action bar above the tab bar. A secondary action (for example Swap or Discard) sits to its left in an outline style.
- **Mobile first.** Design at 390 px wide. Web first, then iOS from the same Expo codebase.
- **Accessible as built.**
  - Touch targets are at least 44 px.
  - Every control is a real button, link or input with a label.
  - Icon-only buttons have `aria-label` / `accessibilityLabel`.
  - Text contrast is at least 4.5:1.
  - Status changes are announced; toasts are live regions.
- **Every feature is measurable.** The event list lives in `docs/analytics.md`. A feature isn't done until its events fire.
- **British English** in all copy: "favourites", "colour", dates like "Tuesday 10 Nov".

## 2. The model: two weeks at once

- **Current week:** the week being lived now, planned and shopped the week before. It drives the **Home** and **Tonight** tabs.
- **Plan week:** the following week, planned in the **Plan** tab. Finishing the plan ("Done · set this week") makes it the current week straight away (as the prototype does), and a fresh empty plan for the week after starts.
- Weeks run Monday to Sunday.
- "Today" comes from the device date in the household's timezone (Europe/London by default).
- Everything is shared per **household**. Two adults use the same data, protected by Supabase row-level security per household.

## 3. Navigation

- A bottom tab bar has 5 tabs, each with an icon and a label: **Home · Tonight · Plan · Recipes · Usual**.
- Switching tabs never loses state: the plan keeps its step, and recipe drafts keep their edits.
- The **Plan** tab shows a small dot when the plan is past the stock take (step 2 or later) and you're on another tab.
- The **Recipes** tab shows a dot when a recipe has unsaved changes.
- The screen header has:
  - a small uppercase eyebrow line (12 px, letter-spaced, grey);
  - a title (28 px, display font);
  - an optional back button or "New" button.

## 4. Screens

### 4.1 Home (the app opens here)

A dark Tonight card, then three sections, each with a small uppercase heading.

#### Tonight card

- Dark background (`#1B1F1D`). The whole card is one button.
- Shows "TONIGHT", the dinner name (28 px), and tags for the time ("30 min") and people ("For 2").
- Adds a highlighted tag such as "1 ingredient missed in shop" when relevant.
- The bottom bar reads "Ingredients and method →" and opens the Tonight tab.
- If nothing is planned, the bottom bar reads "Choose tonight's dinner" and opens the meal picker for today in the current week.
- "No meal needed" days show that text in place of the dinner name. The bottom bar reads "Choose tonight's dinner", but tapping opens the Tonight tab (prototype behaviour).

#### SHOPPING

**Top-up list card**

- Appears only when something was missed in the shop and a dinner from today onwards still needs it.
- Title "Top-up list", with a label: "N to get" in red, or "All got" in green.
- Each row: round checkbox, item name, "For tonight" or "For Thu and Sat", and the pack size.
- Ticking an item marks it bought and clears its "Missed in shop" flag on Tonight.

**Next week's shop card**

- Title, plus the date range, for example "16–22 Nov".
- A status label:

  | Status | Label colours |
  |---|---|
  | Not started | grey |
  | In progress | amber |
  | Ready to shop | blue |
  | Completed | green |

- A 4-segment progress bar labelled Stock / Week / Shop / Gaps: green for done, orange for current, grey for not started.
- One line of detail and one primary button:

  | Status | Detail line | Button |
  |---|---|---|
  | Not started | "Starts with a stock take" | Start |
  | In progress | "Stock take started" or "4 of 7 days planned" | Continue |
  | Ready to shop | "22 items on the list" or "3 of 22 got so far" | Go shopping, or Continue |
  | Completed | "1 dinner missing something" or "Shopped · 22 items got" | Sort gaps, or Finish |

- Each button jumps to the right Plan step.

#### KITCHEN

- One row: a box icon, "Update stock take", a summary line ("4 items at home · 1 to check" or "5 items to check") and a chevron.
- Opens Plan → Stock take.

#### THIS WEEK SO FAR

Two tiles side by side (definitions in section 6):

- **Items used**, for example "2 / 23 items used", with a bar.
- **Dinners cooked**, for example "1 / 6 dinners cooked", with a bar.

### 4.2 Tonight

- Header eyebrow "Tonight · Tuesday 10 Nov"; the title is the dinner name.
- Tags show the time and "For N people".
- If anything was missed in the shop, a red notice reads: "Not captured in the shop: X. Cook without it or swap tonight's dinner."
- **Ingredients** are scaled to tonight's number of people (`qty × serves / recipe base`) and formatted as in section 6. Missed items carry a "Missed in shop" tag.
- **Method** is a numbered list of steps. With none: "No method saved for this recipe yet."
- One outline button, "Swap tonight's dinner", opens the meal picker for today in the current week.
- Other states: "No meal needed tonight." and "Nothing planned for tonight."

### 4.3 Plan: a 4-step loop for the following week

- A 4-step bar under the header, labelled **Stock · Week · Shop · Gaps**. You can tap back to any step already reached.
- Eyebrow: "Planning 16 Nov · step N of 4".

#### Step 1: Stock take ("What's at home?")

- Intro: "Check what's left from this week, and add anything else in the cupboard. What you have comes off next week's list."
- The "AT HOME" list has a counter: "N to check" in orange, or "All checked" in green.
- Each row shows the name and "amount · note" (for example "225g · Unopened"), with a **Have / Gone** pair of buttons.
  - Have is green when selected; Gone is dark.
  - Tapping a selected button clears it.
- The list is seeded from what's left of the current week (rule in section 6, "Stock-take seed"). A new household's first plan has nothing to seed from, so it starts empty.
- "+ Add something else you have" opens the ingredient search. An added item defaults to Have, with one pack and the note "Added by you".
- A notice shows items carried over from last week ("Buy later" items, section 6).
- Action bar:
  - **Save** (secondary): keeps progress, goes to Home and shows the toast "Stock take saved". This is how mid-week stock updates work.
  - **Next: plan the week** (primary): disabled until every item is Have or Gone, showing "Next · N to check" while waiting.

#### Step 2: Plan the week

- The week starts **empty**. **Load usual week** fills it. If that replaces a planned week, the toast offers Undo.
- Hint: "Tap a day to add a dinner, or start from your usual week." Once something is planned: "Tap a day to change it."
- Seven day cards. Each has the day and date, the meal name, its time and a chevron.
  - A green line "Uses X from home" appears when the dinner uses stock.
  - A people stepper (−, person icon + number, +) runs from 1 to 8.
  - An empty day has a dashed border and reads "Nothing planned · Tap to add a dinner".
  - A "No meal needed" day has an amber card and reads "Nothing to buy".
- **Unused stock warning**, shown before the shop once at least one day has a dinner or "No meal needed": "Not used by any dinner yet: Halloumi. Swap in a meal that uses it before it goes to waste."
- **REGULARS**: "Everyday things. Ticked ones go on this week's shop."
  - Square checkbox rows with name and pack size.
  - Defaults: milk, bread and eggs ticked; toilet roll, washing-up liquid and bin bags unticked.
  - Regulars are separate from recipes and never subtract stock.
- Primary button: "Confirm week · N items". Disabled as "Add a dinner first" until at least one dinner is planned.

#### Step 3: Shop

- Mode buttons:
  - **In store** (selected, "Tick as you shop").
  - **Online**: greyed out, dashed border, "Coming soon". Tapping it shows the toast "Online ordering is coming soon".
- A progress card: "N of M got", with a bar.
- Hint: "Tick each item as it goes in the trolley. Leave anything you can't get."
- The list is grouped by aisle in this order: Fruit & veg, Meat & fish, Bakery, Dairy & eggs, Cupboard, Regulars. **Every item starts unticked.**
- Each row: round checkbox, name, a line such as "Need 1.1kg · 300g at home · Fajitas, Thai curry +2", and "2 × 500g". Ticked rows are struck through.
- Empty list: "Nothing to buy. Everything this week needs is already at home."
- Primary button: "Finish shop · N not got", or "Finish shop" when everything is ticked.

#### Step 4: Gaps ("Anything missing?")

- Each dinner that needs an unticked ingredient gets a card: day and date, dinner name, and "Missing: Coconut milk" in red.
- Three buttons:
  - **Swap meal** opens the picker. Meals that use only what you've got come first, marked "Uses only what you've got"; others say "Needs N things you didn't buy".
  - **Buy later** carries the item over to the following week's list.
  - **Cook without** keeps the dinner as it is.
- A resolved card shows a green tick and its status.
- Nothing missing: "Every recipe is covered."
- Footer line: "Once you're done, Home shows this week from Mon 16 Nov."
- Primary button: "Sort N dinners to finish" (disabled) until every card is resolved, then "Done · set this week".

### 4.4 Meal picker (bottom sheet)

- Title: the day and date, prefixed "Tonight ·" for the current week. Drag handle and close button.
- A search box at the top.
- First option: **No meal needed**, an amber card with "eating out, away…". Never call it "takeaway".
- Then the recipes:
  - when planning, meals that use unused stock come first, with "Uses X from home";
  - in gap-fix mode, the ranking from 4.3 step 4 applies.
- Last: "+ Add a new recipe for Tuesday". It opens Recipes → Add; after the recipe is saved it lands on that day and you return to where you were.
- Every swap shows a toast with **Undo**.

### 4.5 Recipes

#### List screen

- A search box, then recipe cards: name, "time · makes N · N ingredients", and a green tag showing which days it's used in the plan.
- A "New" button in the header.
- Unsaved draft banner: "Unsaved changes · X isn't saved yet · Resume".

#### Add sheet: three ways

- **Paste a link.** Validates the URL ("Paste a recipe link first.", "That doesn't look like a link…"), shows "Importing…", then opens a draft with the note "Imported from the link. Check the amounts, then save."
- **Photo of a cookbook page.** Shows "Reading the page…", then opens a draft with the note "Read from your photo. Check every amount before saving."
- **Write your own.** Opens an empty draft.

#### Editor

- **Recipe name** input. The error "Give the recipe a name to save it." shows inline, with `aria-invalid`.
- **Recipe makes N** stepper, 1 to 12, with the hint "We scale it to who's eating each night".
- **Ingredients** list. Each has − / + buttons (steps: 50 g for weights, ½ for jars, 1 otherwise) and a delete button.
- "+ Add ingredient" opens the ingredient search.
- **Method steps.** Imported recipes have them. An editable step list (add, edit, reorder, delete) in the same visual style. *This is the one agreed addition beyond the prototype.*
- Action bar: **Discard** (secondary) and **Save recipe** (primary, dark). With no changes: "No changes", disabled.
- Saving needs at least one ingredient.
- Leaving with unsaved changes opens a sheet: "Save changes to X?" with Save changes / Discard changes / Keep editing.
- Drafts survive tab switches.

### 4.6 Usual

- A **read-only** view of the standard week: 7 rows of day, meal, and "time · for N".
- Used by "Load usual week". No editing in v1.
- Built in milestone 8 as the prototype shows: eyebrow "Your standards", title "Usual week", the line "Your standard dinners. Load them into a week from the Week step.", then the seven rows ("No meal needed · Nothing to buy" on an amber card). No action bar. If it can't load: "We couldn’t load your plan. Check your connection and try again." with "Try again".

### 4.7 Shared planner (agreed addition beyond the prototype)

Two logins share one planner. It follows the familiar two-person music-plan pattern: the owner shares a link, the other person opens it, signs in and joins. Same look as the rest of the app; no third-party branding.

- **Home → HOUSEHOLD** (after the other sections): one row in the Kitchen row's style, with a people icon and a chevron.
  - On your own: "Invite someone to plan with you" · "Share this planner with one other person". Opens the invite sheet.
  - Shared: "Shared with <email>" · "2 people share this planner". Opens the shared-planner sheet.
- **Invite sheet** ("Invite to your planner"):
  - "Send this link to the one person you want to plan with. They'll see and change the same recipes, plans and shopping list."
  - The link, then "The link works once and expires on Sunday 20 Dec."
  - **Copy link** (primary) → toast "Link copied". **Share link** (outline; native share sheet, or the browser's where it has one). **Reset link** (text) → new link, toast "New link made. The old one no longer works."
- **Join page** (`/join/<token>`), eyebrow "Meal planner":
  - Valid: "You're invited" · "Join to share one meal planner: the week's dinners, recipes, stock take and shopping list. You'll both see and change the same plan." Primary: "Sign in to join" (signed out) or "Join planner".
  - If you already have a planner of your own, an amber note: "You'll leave the planner you use now. Its recipes and plans will be deleted."
  - Someone signing in from the link joins straight away, without getting a starter planner first. Sign-in says "Sign in to join the planner you were invited to…".
  - After joining: Home, toast "You've joined the planner".
  - Other states: "Link expired", "Link already used", "Planner is full" (two people already), "Link doesn't work", "You're already in". Each explains what to do; signed in, the primary is "Go to Home".
- **Shared-planner sheet**: both emails ("You · Owner", "Joined by link"), "Two people can share a planner."
  - The owner can **Remove from planner** → "Remove <email>?" · "They'll lose access to this planner straight away. You can invite someone again afterwards." → Remove / Keep sharing.
  - The other person can **Leave planner** → "Leave this planner?" · "You'll stop seeing these plans and recipes, and start again with a planner of your own." → Leave planner / Stay.
- **Rules**: at most two people per planner. One live link at a time; it works once and lasts 7 days. Only the owner makes or resets links; the owner can't leave. Joining deletes the joiner's own planner if they're its only member; someone already sharing a planner must leave it first.

### 4.8 Shared components

| Component | Notes |
|---|---|
| Toast | Dark, above the action bar, optional Undo, about 3 s (5 s with Undo) |
| Bottom sheet | Handle, title, close button, scrim that closes on tap |
| Segmented pair | Have / Gone |
| Round tick checkbox | Shop and top-up |
| Square checkbox | Regulars |
| People stepper | 1–8 |
| Status label | Next week's shop |
| Section heading | Small uppercase |
| Card | White, 1 px `#E2E4DE` border, 16 px radius |

## 5. Visual tokens

Restyled in milestone 17; `src/ui/tokens.ts` is the source. The prototype's own palette and fonts no longer apply.

| Token | Value |
|---|---|
| Background | `#F2F2F7` |
| Surface | `#FFFFFF` |
| Ink | `#1C1C1E` |
| Muted text | `#636366` |
| Primary, success | `#1B7A3E` |
| Shopped text | `#17683A` |
| Planned text | `#9A4700` |
| Error | `#C4291C` on `#FDECEA` |
| Amber notice | `#7A4300` on `#FFF4E0` |

- **Type:** the system font (San Francisco on Apple devices). Titles 32 px bold; section headings 18 px semibold; body 16 px; secondary text 13–14 px. No uppercase labels.
- **Shape:** grouped lists 16 px radius with hairline dividers and no outline; buttons are 52 px pills; targets at least 44 px.
- **Contrast:** text at least 4.5:1.

## 6. Domain rules (unit-test all of these)

### Ingredient catalogue

Each item has a name, a unit (`g`, `fillets`, `cloves`, `tins`, `jars`, `sheets`, `pots`, `ml` or none), an aisle, a pack size and a pack label. The prototype's `CAT` constant is the seed list; see "More ingredients, and your own".

### Scaling

The amount for a day is `ingredient.q × day.serves / recipe.base`.

### Formatting

- Grams: below 1000 shows as "350g"; 1000 and over shows in kg to one decimal ("1.1kg").
- Halves show as "½".
- Units are singular at 1 or less ("1 tin", "½ jar").
- Unitless items show as a bare number.

### Weekly list

1. Add up the scaled amounts per ingredient across planned dinners. "No meal needed" and empty days add nothing.
2. Subtract stock marked **Have**.
3. If the remainder is zero or less, leave the item off the list.
4. Otherwise round up to whole packs: `packs = ceil(remainder / pack)`.
5. Carried-over items are merged into the demand before stock is subtracted: each adds a token amount, so the item ends up as at least one pack, unless it's covered by stock marked Have (prototype behaviour). Its source line reads "carried over".
6. Add one of each ticked regular.

### After the shop

- **Missing:** an ingredient row left unticked. Regulars never count as missing for dinners.
- **Gap cards:** one per dinner with a missing ingredient. All must be resolved (swapped, buy later, or cook without) before finishing.

### When the plan is finished

- Ingredients marked **Buy later** carry over to the next plan.
- Missing ingredients for dinners marked **Buy later** or **Cook without** become the new current week's "missed in shop" set. That set drives the Tonight flags and the Home top-up list.
- Stock answers, extra stock items, ticks and gap choices reset. Regulars go back to their defaults.

### Current week

- **Top-up list:** the missed items whose last use in the current week is today or later. Ticking one marks it bought and removes the Tonight flag.
- **Items used:** the distinct ingredients used by the current week's dinners. An ingredient counts as used once its last planned use falls before today.
- **Dinners cooked:** the planned dinners before today.

### Plan week

- **Which week:** the week after the current one. A new household has no current week, so its first plan is next week (as in the prototype); Home and Tonight show "Nothing planned" until that plan is finished.
- **The week Home and Tonight show (agreed, milestone 6):** the finished week that starts this Monday. A plan finished before its Monday waits: Home and Tonight keep showing the week you're in, and switch on the Monday (the prototype switched straight away). With no finished week for this Monday, they show "Nothing planned"; choosing tonight's dinner then starts an empty week for this Monday, unless this Monday's week is still being planned, in which case it opens the Plan tab.
- **Stock-take seed (agreed, milestone 4):** anything bought or at home that the current week's dinners don't fully use. Per ingredient: stock marked Have, plus whole packs of every ticked list item, less the week's scaled demand. It's worked out when the plan is finished ("Done · set this week"), so later top-ups and changes to that week don't change it; the stock take is where you correct it. Leftovers round down (whole grams, or halves of other units); anything under 1% of a pack is dropped. Regulars aren't stock. Rows are listed by aisle, then name, with the note "Left after Chicken fajitas" (the last dinner that uses it) or "Not used by any dinner".
- **Unused stock:** items marked Have that no planned dinner uses.
- **Next week's status:**

  | Status | Rule |
  |---|---|
  | Completed | shop finished (Gaps step reached) |
  | Ready to shop | Shop step reached |
  | In progress | anything answered or planned, or Week step reached |
  | Not started | otherwise |

### Test fixture

The prototype's usual week with every leftover marked Have and default regulars gives a **22-item list** (19 ingredients + 3 regulars).

### Agreed details from the prototype

- Picking a recipe for a day sets serves to 4 if the recipe makes 4 or more, otherwise 2. "No meal needed" keeps 2.
- An ingredient added in the editor starts at `min(pack, 200)` g for weights, otherwise 1. Steppers never go below one step.
- Saving with no ingredients shows the toast "Add at least one ingredient to save".
- A recipe saved from the picker's "+ Add a new recipe" lands on that day with the toast "Saved and put on Tuesday"; on the Gaps step, that day counts as swapped.
- Other save toasts: "Saved" (existing) and "Saved to your recipes" (new).
- Swapped gap cards stay listed, reading "Swapped in. Nothing missing now."
- Finishing shows the toast "Week of 16 Nov is set. Home now shows it." and goes to Home. Agreed change (milestone 6): a week finished before its Monday reads "Week of 16 Nov is set. Home shows it from Monday.", since Home switches on the Monday.
- Picker toast: "Tuesday: Chicken fajitas" (or "Tuesday: no meal needed"), with Undo. Undo restores both weeks and the gap choices.
- Load usual week toast: "Usual week loaded" (with Undo only if something was planned).
- Toasts last 2.8 s, or 5 s with Undo.
- The picker hides the day's current meal. "No meal needed" is hidden when it's already set.
- The Usual screen's eyebrow is "Your standards"; its title "Usual week". Recipes eyebrow is "N recipes"; Home eyebrow is today's date, title "Home".
- Editor eyebrow: "New recipe", "Unsaved changes" or "Recipe"; title is the name or "Untitled recipe".
- Ticks on the top-up list can be undone by tapping again.
- Agreed change from the prototype: on a "No meal needed" day, Home's Tonight card link reads "Set for tonight · Change", so it's clear the day was set on purpose. An empty day keeps "Choose tonight’s dinner".
- New copy not in the prototype (milestone 3), approved: "We couldn’t load your recipes. Check your connection and try again." with "Try again"; save failure toast "Couldn’t save. Check your connection and try again."; method steps: heading "Method", "N steps", "Add step", placeholder "Describe this step", buttons "Move step N up/down", "Remove step N".
- The unsaved-draft banner is left out, as in the prototype: a draft stays in the editor until saved or discarded (agreed).
- On web, sheets open and close without a slide (as in the prototype); iOS keeps the slide.
- Approved (16 Dec): the sign-in screen and its messages (`src/features/auth`), the web analytics consent banner (`src/features/consent/ConsentBanner.tsx`) and the shared-planner copy in section 4.7, all as built.
- Milestone 5, kept from the prototype: the shop list always follows the dinners, so swapping a dinner on the Gaps step can leave another dinner short (a second fajitas night needs more soured cream than was bought), and that dinner then gets a card of its own.
- Milestone 4, new copy, approved: "We couldn’t load your plan. Check your connection and try again." with "Try again"; stock-take seed notes "Left after Chicken fajitas" and "Not used by any dinner". With nothing to check, the AT HOME counter and list are hidden and only "+ Add something else you have" shows.
- Milestone 4, agreed changes from the prototype: closing the add sheet without starting a recipe forgets the picker day it was for; and the day stays with the new recipe across the unsaved-changes sheet (the prototype would put the draft being saved there on that day instead, or forget the day on Discard).
- Milestone 6, new or changed copy, approved (17 Dec): "We couldn’t load this week. Check your connection and try again." with "Try again"; the Tonight card's screen-reader label on a day without a dinner says what a tap does ("Tonight: nothing planned. Choose tonight’s dinner", "Tonight: no meal needed. Set for tonight · Change"), where the prototype always said "Open ingredients and method"; the toast above.
- Kept from the prototype: Home's Tonight chips read "For 2" and Tonight's tag "For 2 people"; Tonight's picker title repeats the header's "Tonight · Thursday 17 Dec"; picker rows show the cooking time twice when there's no note (as in planning).
- Kept from the prototype: a carried-over item also needed this week can read "Need 1 tins", and stock that partly covers a need counts as got in the gap swap picker.

### Plan any dates (agreed, milestone 10)

- **A plan is a first day and 1 to 21 days**, set at the top of the Days step: "From" (today up to four weeks ahead; never in the past) and "For" (days). The step is now "Plan your days"; its bar label is "Days"; the buttons read "Next: plan your days", "Confirm · N items" and "Done · set the plan". The eyebrow reads "Planning 21–27 Dec · step 2 of 4". A new household's first plan starts today; the next plan starts the day after the last finished one ends, as long as it.
- **Days keep their dates** when the dates change. New dates take the dinner a finished plan has for them, marked **Shopped**. A plan not yet shopped that is left with a past start moves to today.
- **Changing a shopped day:** keeping it costs nothing (nothing is bought again). Changing it shows "Bought, now not used: …" on the card, and what was bought for it counts as at home for the rest of the plan. There's no warning for a day that wasn't shopped.
- **Finished plans can overlap.** For any date, the plan finished last wins. Home and Tonight show the finished plan covering today; one finished early waits for its first day ("21–27 Dec is set. Home shows it from Mon 21 Dec.").
- **Change any day from today on, from Home.** "Coming up" lists the plan's days after today; tap one to change it (past days can't change). What the old dinner would have used goes to the next stock take as Have ("Not used: Chicken fajitas"); what the new dinner needs comes off the stock take where it's there, and the rest goes on the top-up list. Undo puts it all back. A plan being made that covers the same date follows the change, as Shopped.
- **Save on every step.** The Plan tab's secondary button is Save on all four steps ("Plan saved"; on the stock take, "Stock take saved"). The Plan tab and Home reload each time they open, so someone else in the household sees the plan as it was last saved.
- Copy trimmed: "Load usual" (loads the usual dinner for each date's weekday, keeping shopped days), "Ticked ones go on the shop.", "Next shop", "So far".

### Hand over the shop, and stock suggestions (agreed, milestone 11)

- **Send to shopper.** When two people share the planner, the Shop step shows "Sam doing the shop?" with **Send to shopper**. It records the handover and opens the phone's share sheet with "Shopping list ready: 22 items." and a link to `/plan?step=shop`; without a share sheet it copies that message ("Link copied. Send it to them."). Afterwards it reads "Sent to Sam. Their Home shows the list." with **Send again**. The shopper doesn't see it once the list is handed to them.
- **The shopper's Home** shows "Shopping list ready · From Alex · 22 items" with **Start shop** (the Shop step) until the shop is finished. The link opens the Shop step too, once the list is confirmed.
- **The planner's Home** shows "Shop done · Sam got 19 of 22 · 3 not got" with **Check gaps** (the Gaps step) once the shopper finishes, until the plan is set.
- **From your stock.** When planning a day, the meal picker lists first the recipes with at least half their ingredients at home and not already used by the other planned days: "Have everything", "Have 5 of 6 · need limes", "Have 3 of 6 · need 3 things". Fewest missing first. "All recipes" follow. Not shown when swapping from a gap card, which already ranks by what you got. (Home and Tonight get this with live stock, milestone 13.)
- The **Kitchen** section is removed from Home; the stock take opens from the Plan tab.
- **The step bar is buttons.** Each step is a rounded button: the current one filled, steps you can go back to outlined with a tick, steps not reached yet dashed grey and not tappable (they were thin bars with labels).

### Tabs, Plan calendar and My setup (agreed, milestone 12)

These replace the prototype's four tabs (Home, Tonight, Plan, Recipes, plus Usual) and the 4-step Plan screen with its step bar.

- **Tabs: Home · Stock · Plan · Shop · My setup.** Tonight opens from Home. Recipes, Household items and Usual week open from My setup, each with a back button; while one is open, My setup is the tab shown as current.
- **Stock** is the stock take ("What's at home?") on its own tab. Its button is "Next: plan your days" (disabled with "Next · 3 to check" until everything is answered), which opens Plan. Once past the stock take it reads "Plan your days". Save sits to its left.
- **Plan is a calendar.** A week at a time: "‹ This week ›" (or "Next week", or the dates), a strip of seven days with a dot (green Confirmed, amber Planned), then the seven days listed with a **Confirmed** or **Planned** tag.
  - Confirmed: days already shopped for, from this plan or a finished one. Planned: a dinner chosen but not shopped for.
  - Tap any day from today on to choose or change its dinner. Past days are view only. The picker lists "From your stock" first, as in milestone 11.
  - Tapping a day after the plan's last day, or before its first (not before today), takes the plan to that day; a plan runs 21 days at most. This replaces the From and For controls of milestone 10.
  - Changing a confirmed day from a finished plan works as it does from Home (milestone 10): what isn't used goes to the next stock take, what's needed to the top-up list, with Undo.
  - Load usual, the unused stock warning and the household items to tick for this shop stay under the days.
  - The button is "Confirm · 22 items" ("Add a dinner first" with no dinners). It drops empty days at either end of the plan, makes the list and opens Shop. Once confirmed it reads "Go to shop · 22 items". Save sits to its left.
- **Shop** is always on the tab bar. Before the plan is confirmed: "Confirm your plan to make the shopping list." with **Go to Plan**. After: "Shopping for 28 Dec–3 Jan", the list with Send to shopper (milestone 11) and **Finish shop**, then "Anything missing?" with **Done · set the plan** and **Back to list** to its left. The link Send to shopper sends is now `/shop?from=link`; old `/plan?step=shop` links still open the list.
- **My setup** ("Set once, change any time") lists Recipes, Household items and Usual week, then Household (who you share the planner with, moved from Home).
  - **Household items** (the regulars): tick which go on every shop; tap one to change its name or how much ("1 jar", "4 pints"), or to remove it; **Add an item** adds your own. A new item ticked for every shop goes on the plan being made too.
  - **Usual week** is changeable: tap a day to pick its dinner (or No meal needed), and set how many it's for.
- Home's buttons open the tab for where the plan is: Stock, Plan or Shop.

### Live stock and Cooked (agreed, milestone 13)

- **Stock is live.** The Stock tab's list is what's at home that no planned dinner needs. It stays up to date:
  - Tap an item to change how much is left ("How much is left?", with **Save amount**), or tap **Used up** (marks it Gone). The list says "Keep it up to date as you use things: tap an item to change how much is left."
  - Changing or dropping a dinner already puts what it doesn't use back on the list (milestone 10). The shop adds what's left over from what you bought once the plan is set.
  - Cooking a planned dinner doesn't change the list: its ingredients were never on it.
- **Cooked.** Tonight's main button is **Mark as cooked**, with **Swap** to its left. It shows "Cooked: Thai green curry" with Undo, then a **Cooked** tag on Tonight and on Home's Tonight card. Home's "dinners cooked" counts past days and dinners marked Cooked. With no dinner tonight, the button is "Choose tonight's dinner" or "Swap tonight's dinner", as before.
- **From your stock on Home and Tonight.** Picking a dinner for today or a coming day lists "From your stock" first, from the Stock tab's list, as on the Plan tab (milestone 11).

### Coming up on Home (fix after milestone 14)

- Home's "Coming up" shows tomorrow only, with "Nothing planned" when it's empty, then **Open plan** (it was the next seven days until after milestone 18), from every plan: the plan you're living in and other confirmed plans (tagged **Confirmed**), and the plan being made once it's saved (tagged **Planned**, days with a dinner chosen only).
- **Plan says whether each dinner's ingredients are in.** Any dinner can be planned, whatever's at home. From today on, its row reads "All ingredients in" (green), "Still need limes and mixed peppers" or "Still need 4 things" (amber). In means at home (marked Have) or ticked in the shop, with earlier days using what's at home first; for days already shopped for, nothing missed. "Uses … from home" shows only while something's still needed. Past and cooked days say nothing.
- **Suggested, when choosing a dinner.** Under "From your stock", until you type in the search box:
  - **Like your usual**: the recipe sharing most ingredients with a dinner in your usual week ("Similar to Chicken fajitas").
  - **Something new**: the one least like them. Neither is in the usual week or already planned. **Show others** moves on to the next two.
  - **More like your usual, online** and **New ideas online** search recipe sites (milestone 14), sending one usual dinner's name and what's at home.
- **Not decided yet.** Changing a day that has something set offers "Not decided yet · clears this day", under No meal needed. The day goes back to "Nothing planned" with no tag, and needs nothing from the shop. For a day already shopped for, its food goes back to Stock ("Not used: …"). Undo restores it. No meal needed stays for nights you know you won't cook. It isn't offered when swapping from a gap card.
- Tapping a day changes it: this plan's days here, as before; other days open that day's picker on the Plan tab.

### Swapped, and one shop (agreed, milestone 15)

- Changing a confirmed dinner says "Swapped: Tuesday is now Chorizo pasta · 2 to buy" (or "Swapped: Tuesday, no meal needed"), with Undo. Filling an empty day isn't a swap: "Tuesday: Chorizo pasta".
- What a changed dinner needs is on the list for that day only. Another dinner using the same thing, already bought, doesn't say "missed in shop". Something missed in the main shop is missing from every dinner that uses it. Undo takes back exactly what the change did.
- The day is tagged **Swapped** instead of Confirmed on Home's Coming up and the Plan calendar, whose key shows Swapped while there is one. Choosing the original dinner again clears it.
- Whatever this week's dinners still need, after a swap or missed last time, is ordinary shopping: it's in the Shop tab's one list, by aisle, with "For Thu". It has no list of its own there. An ingredient the next plan also needs is one row, with a pack for each, and one tick for both.
- With no plan confirmed yet, Shop shows those items ("Shopping for this week's dinners") with the usual ticks and progress, then "Confirm your plan to add its shopping here." and **Go to Plan**. The Shop tab has its dot while any are left to buy.
- Home's top-up list stays, and ticks match in both places.
- **Shopping ahead (agreed, milestone 16):** confirmed plans that start later are part of the same list straight away, with the date ("For Tue 5 Jan"). The heading then reads "Shopping for your confirmed dinners". Home's top-up list stays this week's only.
- An item put on the next plan's list by "Buy later" is the same pack this week's dinner is waiting for, so it's counted once.

### Simpler flow and a calmer look (agreed, milestone 17)

These replace the matching parts of the prototype and of the milestones above.

- **No Save buttons.** Every change saves as it's made, on every screen. Stock amounts save on each tap; a household item saves when its sheet closes; a recipe already in the library saves itself moments after each change and on the way out. Adding something new still has its own button (**Add recipe**, **Add**), because nothing exists until then. The unsaved-changes sheet only shows for a new recipe, or one that can't be saved as it is (no name, no ingredients, no signal).
- **Back buttons.** A "‹ Back" link sits above the title on Tonight, on every My setup screen, and on every step of Next shop. On "Anything missing?" it goes back to the list.
- **Nothing to confirm.** The shop follows the plan as dinners are added, so there's no Confirm step. The first item ticked, "Send to shopper", or Next from the plan starts the shop. Empty days at either end of the plan are dropped when the shop is finished. Days shopped for are tagged **Shopped** (was Confirmed); Planned and Swapped stay.
- **Next shop is guided.** From Home's Next shop card the four steps run in order, "Step 1 of 4" to "Step 4 of 4", each with Back and one Next button: "Next: plan your days" (once everything is checked), "Next: shop · 22 items" (once there's a dinner), "Finish shop · 3 not got", "Done".
- **The tabs are flexible.** Opened from the tab bar, Stock, Plan and Shop have no order: no step line, no Next, nothing locked. Shop shows the household items and "Add dinners to your plan and what they need shows up here." until there's a dinner; after that it can be finished from there too.
- **Shop needed.** Home says "Shop needed for planned dinners" with what's to buy ("To buy: coconut milk, limes, mince and 4 more"). Tapping it opens Shop. It counts what shopped dinners still need and what the plan being made has to buy, until that shop starts. (Replaced the "Need a top-up shop?" Yes/No question after milestone 18.)
- **Tonight from the plan.** With no finished plan covering today, Home and Tonight show today's dinner from the plan being made. It's changed on the Plan tab.
- **Look.** Closer to Apple's own apps: the device's system font, large titles, white grouped lists on light grey, one green accent, status as plain coloured text. No uppercase labels, dashed boxes, dark cards or arrows in buttons. The tokens below are the current ones.

### Use it up, and dinner ideas while shopping (agreed, milestone 18)

Dinner ideas have since moved to Plan: see "Plan ahead, and shopping any time".

- **Use-by dates.** Tapping an item in Stock also offers "Use by": No date, Today, Tomorrow, or one of the five days after. It's optional and saves on the tap. The row then reads "200g · Use by Tue 5 Jan". A date carries over to the next stock take, unless more of that item was bought.
- **Use it up (Home, under Tonight).** Shows when something at home is due within three days and no dinner planned by then uses it: "Baby spinach · use by Tue 5 Jan", the recipe that uses it and needs least buying, and "Have 4 of 6 · need 2 things". Food past its date isn't suggested. **Explore other ideas** looks online for dinners using that food. With no recipe for it, only the online link shows.
- **Dinner ideas (Shop, above the list).** Two dinners that aren't already coming up:
  - **From your stock**: the dinner that needs least buying on top of what's at home; food due soon counts first.
  - **Something different**: another of your recipes, a new one each day. **Explore more like this** looks online for similar dinners.
- **Choosing one** opens a sheet: what's at home, what to buy, and "Which day?" with the next seven days and the rest of the plan (for Use it up, only up to the use-by date). The day's plan, the shopping list and Undo all follow. An online dinner is imported and checked as usual, then asks which day.
- Exploring sends only food names and the recipe's name to the ideas search.
- Reminders were considered and left out for now.

### Plan ahead, and shopping any time (agreed after milestone 18)

These replace the matching parts of the prototype and of the milestones above.

- **Coming up (Home)** is the next three dinners after today, from any plan, in the next two weeks. It's view only: tapping one opens that day in Plan, where it's changed. With none, "No dinners planned". **Open plan** stays.
- **Plan ahead** replaces "Next shop" on Home. It lists the days with nothing planned in the next seven, today and cleared days included: "3 days to plan: Thu, Sat, Sun", with the date for a day that isn't this week ("Mon 21 Dec"), or "The next 7 days are planned". There's no fixed week and no dates. The button says the next step: **Check stock**, **Plan 3 days**, **Go shopping** or **Finish shop**; with nothing to do there's no button. Its three steps are Stock, Days and Shop ("Step 1 of 3").
- **A plan covers only the days it's needed for.** Choosing a dinner for a day adds that day, and days nothing is planned for no longer hold the plan to a week. Plan opens on the week with the first day still to plan. **Load usual** fills only the empty days on screen, from today on; it never replaces a dinner.
- **Tonight says what's missing**: "Missing coconut milk", or "3 ingredients missing". Whatever a dinner still needs is on the Shop list by itself, and stays right when a day is cleared, moved or swapped. The tag on Tonight's ingredients is "To buy" (was "Missed in shop").
- **Clearing a shopped day** (Not decided yet, or No meal needed) first says "You've already bought food for this", with what it was. Then: **Move it to another day**, **Choose a different dinner** that uses the same food, or **Clear the day**, which keeps the food in Stock as Have.
- **Swap with another day**, in the dinner picker, exchanges two days' dinners without choosing them again. Food already bought goes with its dinner. A day with nothing planned just takes it. Undo puts both back. Up to 14 days ahead; cooked dinners don't move.
- **One shopping message on Home.** "Shop needed for planned dinners" counts everything planned dinners still need, before and during the shop. Plan ahead covers planning only.
- **Shopped means everything's in.** With something still to buy the day says **Part shopped**; with nothing bought for it yet, **Planned**.
- **Household items** is the name everywhere, the Shop list's last group included (was "Regulars").
- **Finish a shop at any time**, once something's ticked. When more is left than got, it asks first: "Finish with 20 items not got?", **Finish shop** or **Keep shopping**. Ticked items are bought; the rest stay on the list, for the dinner waiting for them. "Shop finished. 2 items stay on your list." This replaces the "Anything missing?" step, its Buy later, Cook without and Swap meal, and the planner's **Check gaps**. The planner's Home says "Shop done" for the rest of that day.
- **Stock has two checks.** The Stock tab is a quick check: food that coming dinners use, or that's due within three days or past its date, with **Show all 11 items** under it. Stock from Plan ahead is the full check.
- **Buy first** is at the top of the Shop list: what tonight and tomorrow still need, taken out of its aisle.
- **Dinner ideas are in Plan**, under the days, not in Shop.
- **Food at home that no planned dinner needs informs every suggestion**: "From your stock", "Suggested", Dinner ideas, and what's sent when looking online (food names only). It counts unless it's marked Gone, checked or not.

### Easier to use (agreed after a UX review)

These replace the matching parts above and in the prototype.

- **Stock check: tick what's there.** One tick per item, in place of Have and Gone. **Next: plan your days** is never greyed out: anything not ticked counts as gone ("4 items not ticked: counted as gone", with Undo). Unticking an item says it's gone. On the Stock tab's quick check, an item never ticked isn't counted as gone, as there's no end to that check. Still no "tick all".
- **Home's order** is Tonight, Shopping, Plan ahead, Coming up, Use it up, So far. Plan ahead has no **Go shopping** button: "Shop needed" opens the shop. With no next step it hides its three steps too.
- **Messages go when you change screen**, unless they came with the change ("Shop finished").
- **The dinner picker is shorter.** Swap with another day, No meal needed and Not decided yet share one row. It starts with one dinner from stock, one like your usual and something new; **More suggestions** shows the rest, Show others and the online searches. Each recipe's time shows once.
- **How many people** is set in the day's sheet, not on its row in Plan. The row says "25 min · for 2".
- **Online ordering is hidden** until it works; Shop goes straight to the list.
- **Plan's day markers have shapes** as well as colours: Shopped full, Part shopped half, Swapped a diamond, Planned a ring.
- **Small text is larger**: details are 13 px or more, and 14 px on the Shop list. The tab bar's labels stay at 11 px and the week strip's day names are 12 px.

### Fewer words (agreed after going live)

These replace the matching copy above and in the prototype.

- **Titles match the tabs**: Stock, Plan, Shop, and so do Plan ahead's steps. The small line above a title shows only when it adds something: today's date, "Step 2 of 3", a count.
- **Hints go** where the screen already says it: Plan, Shop, Usual week and My setup have none. Stock keeps one short line, as what isn't ticked counts as gone.
- **An empty day** reads "Add a dinner". Plan says "3 days to plan" or "Next 7 days planned" once, beside **Load usual**.
- **Home**: "Shop needed", and Plan ahead without its status line.
- **Shorter lines**: "Not used yet: Halloumi", "Still to buy: Coconut milk", "Carried over: Coconut milk", "Buy first", "Nothing to buy".
- **Plan's button counts every dinner from today on**, in finished plans too, so a dinner added to a day that was already shopped for no longer leaves it on "Add a dinner first". With nothing left to buy it says **Done** and goes Home.

### One stock list, and ideas in the dinner picker (agreed)

These replace the quick stock check, Plan's Dinner ideas and the picker's "More suggestions".

- **Stock is always the full list**, on its tab and in Plan ahead. Items with a use-by date come first under **Use by**, soonest first, in amber within three days; the rest are under **At home**. Only Plan ahead counts what isn't ticked as gone.
- **Dinner ideas live in the dinner picker**, not on Plan. Up to three **From your stock**, then two **Dinner ideas** in the same rows: one like your usual week, one new. A different pair each day.
- **More ideas** opens a detailed list for that day: **Goes with your plan** (shares two or more ingredients with a planned dinner), **Uses what you have** and **Something different**, up to three of each, with what's at home and what to buy. Then three searches of recipe sites.
- **Online ideas** say why they can't run, and stop before the server's time limit.

### Plan ahead shows one date (agreed)

Replaces the Plan ahead card above. It shows **Next date to plan** and that date ("21 Dec"): no weekday, no list or count of days, no progress bars. The date is the first with nothing planned from today on, cleared days included, however far ahead. One button, **Start planning**, begins the steps at Stock; **Continue planning** picks them up, at Plan once stock is done. Plan opens at that date's week. Finishing a shop is on Shop only.

### One search for new ideas (agreed)

Replaces the picker's three From your stock, its Dinner ideas and More ideas, and "Find ideas online".

- **From your stock** shows one dinner, the best match.
- **Search for new ideas** is the only other way in. It asks what to look for: **Something new** (unlike your usual week), or **something like** one of five dinners you know: favourites, then your usual week's. Nothing is searched for until you choose. **Search for something else** goes back to the choice.
- With something typed in the picker's search it reads **Search for “halloumi” ideas** and searches for that straight away.
- An online search makes at most two web searches. A failure it can't explain shows its code ("Error 400") or where it happened ("Error no reply"). The server sends data every five seconds while it searches or reads a photo, so a phone doesn't give up waiting.

### Ideas from other sites, while online ideas are coming soon (agreed)

The app's own online search is switched off (`src/soon/ready.ts`) because each search costs money. The two sections it comes from still describe how it works when it's on.

- **Search for new ideas**, **Search for “halloumi” ideas** and **Explore other ideas** open one sheet with a search box. It starts with what was typed, or the two foods there's most of at home. **Something new** and **Like Chicken fajitas** (up to three dinners) fill it in.
- **Google** and **BBC Good Food** open their results in a new tab. Nothing is sent until one is tapped, and only the words in the box go.
- "Found one? Copy its link and come back." **Paste a recipe link** opens Import from a link; once saved, the recipe goes on that day.
- **Ideas picked for you: Coming soon**, with **Request**. A request is kept once per person in `feature_requests`; then it says "You’ve asked for this."

### More ingredients, and your own (asked for; details to confirm)

- The list grows from the prototype's 31 to over 400 everyday UK ingredients (`src/domain/seed/groceries.ts` and its migration). Frozen food is under Fruit & veg or Meat & fish: there's no Frozen aisle.
- **Search** finds every word typed in any order, ignores accents and words such as "fresh", and knows other names ("aubergine" for "eggplant"). Thirty show at a time, with "Type to search all" when nothing's typed.
- **Add “Smoked tofu”** is under the results unless that's already in the list. It asks for the name, the aisle, **Each / Grams / Millilitres** and how much is in a pack. The ingredient is the household's own, for recipes and stock.
- **Millilitres** are a unit ("300ml", "1½ litres").
- **Small amounts** step by 5 up to 50, and a small jar or bunch (50 or less) starts at 10. Before, weights never went below 50.
- **Recipe links** match against the whole list. Tablespoons count as 15, teaspoons as 5. A plain word takes the usual kind ("1 onion" is Brown onions), and a different kind is left unmatched ("hazelnut milk" isn't Semi-skimmed milk).

### Cookbook photos are coming soon (agreed)

Reading a photo costs money each time too, so it's switched off (`src/soon/ready.ts`). Add a recipe has **Paste a link** and **Write your own**, then **Photo of a cookbook page: Coming soon** with **Request**, as for online ideas.

### Invite-only, with a daily limit (agreed)

- **New accounts need an invite.** The database refuses any new account that doesn't come with a live invite link or an email on the `allowed_signups` list, which is kept by hand. A link allows up to three new accounts, so a mistyped address doesn't use it up; it still joins only one person. People with an account sign in as before.
- Sign-in says "New here? Open your invite link first." An unknown email gets "That email doesn’t have an account, and new ones need an invite link. Ask someone who uses the planner to send you one.", or "That invite link no longer works. Ask for a new one."
- **Each person gets 10 online searches and 10 photo imports a day** (UK time), counted on the server before Claude is called, failed ones too. After that: "You’ve used today’s 10 searches. Try again tomorrow." Pasting a link is free and isn't limited.

### Ratings, and use-by dates after a shop (agreed)

- **How was it?** Once tonight's dinner is marked as cooked, Tonight asks: **Favourite** or **Not again**. Tapping the chosen one again clears it. It's also at the bottom of each recipe. The household shares one rating per recipe.
- **Favourites** are labelled and come first among equals in suggestions and the recipe list of the dinner picker. **Not again** is never suggested; it stays at the bottom of All recipes, labelled, and can still be chosen.
- **Use-by dates are always optional.** After finishing a shop, "Add use-by dates?" lists fresh food (fruit and veg, meat and fish, dairy and eggs) just bought that the dinners won't use up. **Skip** closes it; it isn't shown when there's none.
- Leftovers as another day's dinner: parked.

### Dinner ideas online (agreed, milestone 14)

- The meal picker (Plan, and Home or Tonight) has **Find ideas online** under "+ Add a new recipe". With something typed in the search box it reads "Find “halloumi” ideas online", and that goes along as a wish. Not offered when swapping from a gap card.
- It opens "Ideas for Tuesday": "Dinners using chorizo ring, penne and more." While it looks: "Looking on recipe sites for dinners that use what you have. This can take up to a minute."
- Up to five ideas under "From the web", each with the site, the time and "Uses chorizo ring and penne", then "Tap one to import it. You can check it before it’s saved."
- Tapping one imports the page as "Paste a link" does (Recipes, with the review note). Once saved it goes on that day, as "+ Add a new recipe" does.
- Nothing found: "No ideas found this time. Try again, or type what you fancy first." with **Try again**. Too slow: "That took too long. Try again." No connection: "We couldn’t look for ideas. Check your connection and try again."
- Only ingredient names (and the wish) are sent: to the `dinner-ideas` Edge Function, which searches with Claude's web search tool and keeps only https recipe pages. The preview shows sample ideas.

## 7. Data model (Supabase)

A proposal; the agreed migration is in `supabase/migrations/`.

| Table | Fields |
|---|---|
| `households` | |
| `household_members` | user ↔ household, role |
| `ingredients` | global catalogue plus household custom items: name, unit, aisle, pack_size, pack_label |
| `recipes` | household_id, name, time_label, base_servings, source (`house`, `imported`, `cookbook`), source_url |
| `recipe_ingredients` | recipe_id, ingredient_id, qty, position |
| `recipe_steps` | recipe_id, position, text |
| `usual_week` | household_id, weekday 0–6, recipe_id or `no_meal`, serves |
| `weeks` | household_id, week_start (a Monday), status (`plan`, `current`, `past`), plan_step, plan_step_max |
| `week_days` | week_id, weekday, recipe_id or `no_meal` or null, serves |
| `stock_items` | week_id, ingredient_id, qty, note, status (`have`, `gone` or null), added_by_user |
| `regulars` | household_id, name, pack_label, default_on |
| `week_regulars` | week_id, regular_id, on |
| `shopping_ticks` | week_id, item_key, ticked |
| `gap_resolutions` | week_id, weekday, choice (`swapped`, `later`, `without`) |
| `carry_over` | from_week_id, ingredient_id |
| `missed_items` | week_id, ingredient_id, position, topped_up_at |
| `household_invites` | household_id, token, created_by, expires_at (7 days), used_by, used_at, revoked_at; reached only through functions |

- Row-level security on every table, by household.
- Seed the development database with the prototype's catalogue, its 8 recipes with their steps, the usual week and the regulars.

## 8. Recipe import

- **Link:** fetch the page server-side in a Supabase Edge Function. Parse the schema.org `Recipe` JSON-LD for name, yield, ingredients and steps. Map ingredient lines to the catalogue with a confidence score, and flag anything that doesn't match for review.
- **Cookbook photo:** upload to Storage, then an Edge Function calls the Claude API with vision. It returns structured JSON (name, servings, ingredients with quantity and unit, and steps), checked against a schema.
- Both routes land in the editor as an **unsaved draft** with the review note. Nothing is added without the user tapping Add recipe.
- Failures show a clear message and a retry. A failed import never leaves a half-saved recipe.

### How it's built (milestone 7)

The failure messages, the unmatched-lines line and the iPhone photo permission text below were approved on 17 Dec.


- **Matching.** Each ingredient line is split into amount, unit and name (fractions, ranges such as "2–3", and packs such as "2 x 400g tins" are understood). The name is matched to the catalogue by its main word, with extra credit for matching descriptive words; a line matches at a confidence of 0.6 or more. Words that change what an ingredient is rule a match out ("tomato paste" isn't Chopped tomatoes). Amounts convert to the catalogue's unit where they can (kg → g, a count of tins); otherwise the catalogue's usual amount is used. Two lines that match the same ingredient are added together.
- **Review note.** Link: "Imported from the link. Check the amounts, then save." Photo: "Read from your photo. Check every amount before saving." Below it, any lines that didn't match: "Not matched: 2 tbsp mirin and 1 star anise. Add them with + Add ingredient if you need them." (one line: "…Add it with + Add ingredient if you need it.").
- **Draft.** Servings become the base (1–12; 2 if the page doesn't say). Time reads "40 min", "1 hr" or "1 hr 15". A link import keeps the page address with the recipe.
- **Link safety.** The Edge Function only fetches public `http(s)` addresses on the usual ports. It refuses private, loopback and link-local addresses, including on every redirect, and stops after 12 seconds or 3 MB.
- **Photo.** The app shrinks the photo to 1,600 px wide (JPEG) and uploads it to a private Storage bucket, in the household's folder. Only household members can add, read or delete photos there. The Edge Function reads it with the Claude API (model `claude-opus-5-5`, structured JSON output checked against a schema, with server-side fallback to another model if a request is refused), then deletes it whether or not the read worked. The Anthropic API key is a Supabase secret.
- **Failures** (shown in red under the field, with the same button as the retry):
  - page couldn't be fetched: "We couldn’t open that page. Check the link and try again."
  - no recipe on the page: "We couldn’t find a recipe on that page. Try another link, or write it in yourself."
  - photo unreadable: "We couldn’t read a recipe in that photo. Try again with the page flat and in good light."
  - too slow: "That took too long. Try again."
  - anything else: "Something went wrong. Try again."
- Cancelling the photo picker does nothing. Closing the sheet while an import runs drops its result.
- **Events:** `recipe_import_started {method}`, `recipe_import_succeeded {method, ingredients, unmatched}` (counts), `recipe_import_failed {method, reason}`. A link that fails the format check is `failed` with reason `invalid_url` and no `started`.

## 8a. Polish (milestone 8)

The new copy and the changes from the prototype below were approved on 17 Dec.

### The shop list without signal
- The app keeps a copy of the plan, this week and the recipes on the device each time they load. Without signal (or when a request takes over 12 seconds), it opens from that copy.
- Ticks on the shop list and the Home top-up list are kept on the device and sent in the order they were made once the network is back (when the device reports it's online, when the app comes to the front, and every 20 seconds while any are waiting). If someone ticked the same item on another phone meanwhile, the last tick to reach the server wins.
- While the app can't reach the server, every tab shows: "No signal. You’re seeing what’s saved on this phone. Shop ticks are sent when you’re back online." It goes as soon as a request gets through.
- Anything else (changing a dinner, finishing the shop or the plan) still needs signal and shows "Couldn’t save. Check your connection and try again." as before.
- Starting the app without signal: you stay signed in, with the household you last used on this device.
- The hosted website keeps its own files on the device (a service worker), so it opens without signal, including from the iPhone Home Screen. It never stores the household's data; the app does that.
- Signing out removes the copies and any ticks not yet sent.

### Accessibility
- Every screen and sheet is checked with axe (WCAG 2.2 A and AA, plus best practice), for 44 px targets, keyboard use of sheets (focus moves in, stays in, Escape closes, focus returns) and 320 px width: `npm run build:preview && npm run a11y`.
- Sheets are dialogs named by their title. The tap-outside area is hidden from screen readers (the Close button does the same job). Each screen's header is a banner landmark.
- Changes from the prototype, so that voice control users can say what they see (WCAG 2.5.3):
  - The Tonight card is named by what it shows ("Tonight, Spaghetti bolognese, 40 min, For 2, Ingredients and method"), where the prototype said "Tonight: X. Open ingredients and method". This replaces the milestone 6 labels for days without a dinner; those read "Tonight, Nothing planned, Choose tonight’s dinner" and "Tonight, No meal needed, Set for tonight · Change".
  - Update stock take is named by what it shows.
  - The Week step's days read "Monday: Nothing planned, Tap to add a dinner" and "Tuesday: Chicken fajitas, 25 min, Uses tortilla wraps from home. Change", where the prototype said "Add a dinner for Monday" and "Tuesday: Chicken fajitas. Change".
- On iOS, sheets don't slide in when Reduce Motion is on.

### iPhone
- On the website, text boxes use 16 px text (the prototype's 15 px makes Safari zoom in when one is tapped). The iOS app keeps 15 px.
- In the iOS app, "Take or choose a photo" opens the system's choice: Take photo · Choose from library · Cancel. If camera access is off: "Camera access is off" · "To take a photo of a cookbook page, turn on Camera for Meal planner in Settings." with Not now / Open Settings.

## 9. Out of scope for v1 / open questions

Don't build these; ask if they block you.

- Online basket ordering (online dinner ideas are a different feature, milestone 14). There are no public Tesco, Asda or M&S basket APIs, so it stays "Coming soon".
- Editing the usual week (read-only for now).
- Offline changes other than shop and top-up ticks (milestone 8 keeps those to the shop list).
- Adding custom regulars, and remembering last week's regulars.
- ~~Seeding the stock take from the current week~~: agreed in milestone 4 (section 6, "Stock-take seed"). Dinners skipped aren't counted: there's no way to mark one skipped yet.
- More Home cards: prep reminders for tomorrow, use-it-up alerts, a week-at-a-glance strip, a waste count.
