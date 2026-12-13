# Milestone 3: Recipes

Screenshots at 390 × 844, taken from the app running against local Supabase (Playwright, no console errors).

| | |
|---|---|
| `01-list.png` | List: "8 recipes", search, rows "time · makes N · N ingredients" |
| `02-no-match.png` | No match: No recipes match “katsu”. Use New to add it. |
| `03-editor-no-changes.png` | Opened recipe: eyebrow "Recipe", action bar "No changes" (disabled) |
| `04-editor-unsaved.png` | After a change: "Unsaved changes", Discard + Save recipe (dark) |
| `05-tab-dot.png` | Switching tab keeps the draft; the Recipes tab shows a dot ("has unsaved changes") |
| `06-unsaved-sheet.png` | Back with unsaved changes: Save changes / Discard changes / Keep editing |
| `07-saved.png` | Saved: toast "Saved", list shows "makes 3" |
| `08-add-sheet.png` | New → Add a recipe → Write your own |
| `09-name-error.png` | Save with no name: "Give the recipe a name to save it." (inline, aria-invalid) |
| `10-ingredient-sheet.png` | Add ingredient: search, A to Z, aisle on the right, excludes what's already in |
| `11-new-recipe.png` | New recipe with an ingredient (starts at 200g) and two method steps |
| `12-after-reload.png` | After a reload: recipe, amounts and steps came back from the database |

## What's built

- **List:** search, rows, "New" in the header, and a load-failed state with Try again.
- **Editor:**
  - name, with its inline error;
  - "Recipe makes" 1–12;
  - ingredients with − / + (50 g, ½ jar, else 1, never below one step) and remove;
  - the add-ingredient sheet;
  - method steps (add, edit, move up and down, remove);
  - Discard / Save recipe / No changes.
- **Rules:**
  - Saving needs a name, then at least one ingredient (toast "Add at least one ingredient to save").
  - Toasts read "Saved" or "Saved to your recipes".
  - The draft survives tab switches.
  - Leaving with changes asks first.
- **Database:**
  - `save_recipe()` saves a recipe, its ingredients and its steps in one transaction, under RLS.
  - Recipes have a `position`, so starters keep the prototype's order and new recipes go last.
  - 16 new pgTAP tests (70 in all).
- **Events:**
  - `recipe_import_started {method: manual}` on "Write your own";
  - `recipe_saved {is_new, ingredients, steps}`;
  - `recipe_discarded {is_new}`, only when there were changes.
- **Preview build:** see `docs/preview.md`.

## Not in this milestone

- "Paste a link" and "Photo of a cookbook page" in the add sheet come with recipe import (milestone 7). Until then the sheet offers "Write your own" only.
- The green "Mon, Thu" tag on recipe rows needs the planned week (milestone 4).
- "+ Add a new recipe" from the meal picker (it returns to the day) comes with the picker in milestone 4.
