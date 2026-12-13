# Meal planner: weekly loop and navigation (updated 13 Dec 2026)

Prototype: "Meal Planner App" design canvas, artboard "Weekly loop with tabs (latest)".
Principle: keep it simple, no unnecessary features, no select-all shortcuts.

## Tabs
Home · Week · Recipes · Usual. Switching tabs keeps your place in the loop. App opens on Home.

### Home (tonight's dinner and prep)
1. Tonight's dinner for today's weekday: time, people, Swap. "What you need" ingredients scaled to the number of people, with "Not got" flags after the shop. Takeaway and nothing-planned states.
2. **Update stock take** button (goes to the stock-take step).
3. **This week so far** card: items used up so far (shopping items whose last planned use was before today) and dinners cooked of planned.

## Weekly loop (Week tab, 4 steps)
1. **Stock take** – leftovers from last shop, each marked Have / Gone (every one must be answered). Items carried over from last week shown here.
2. **Plan the week** – week starts empty; "Load usual week" fills it (undo if it replaces a planned week). Tap a day to choose a meal; set people per night. Meals using stock show "Uses X from home". **Regulars** section (milk, bread, eggs, toilet roll, washing-up liquid, bin bags): tick which go on this week's shop. Kept separate from recipes.
3. **Shop** – one list (recipe ingredients minus stock, rounded to packs, plus ticked regulars), all items start unticked. In store: tick as it goes in the trolley. Online: fill the Tesco / Asda / M&S basket, then tick while unpacking. Unticked = not got.
4. **Gaps** – each dinner missing an ingredient: Swap meal, Buy later (carries to next week), or Cook without.
→ "Done · start next week" returns to the stock take.

### Recipes
Add by link, cookbook photo, or write your own; explicit Save / Discard; unsaved drafts survive tab switches; adding from a day's picker returns to that day.

### Usual
Read-only view of the standard week.

## Open questions
- Online substitutions / out-of-stock handling.
- Cooking method/steps for tonight (currently ingredients only).
- Whether regulars should be editable (add your own) and remember last week's choices.
