# Milestone 7: Recipe import

Screenshots at 390 × 844, from the app running against local Supabase with both Edge Functions served locally (Playwright, no console errors). The link import read a fixture recipe page; the photo import used a stand-in for the Claude API that returns a fixed reply, because the real API can't be reached from the build machine.

| | |
|---|---|
| `01-add-a-recipe.png` | Recipes → New: "Add a recipe" with Paste a link, Photo of a cookbook page, Write your own |
| `02-link-sheet.png` | "Import from a link": intro, "Recipe link" field, help line, "Import recipe" |
| `03-link-invalid.png` | "katsu curry": "That doesn’t look like a link. It should start with https://" (red border, `aria-invalid`) |
| `04-link-no-recipe.png` | A page without a recipe: "We couldn’t find a recipe on that page. Try another link, or write it in yourself." The link stays; the button is the retry |
| `05-link-draft.png` | A recipe page: unsaved draft "Chicken katsu curry", the review note, "Not matched: 2 tbsp mirin. Add it with + Add ingredient if you need it.", six matched ingredients, Discard / Save recipe |
| `06-photo-sheet.png` | "From a cookbook": intro, camera box, "Take or choose a photo" |
| `07-photo-draft.png` | A photo read: "Chicken & leek pie", makes 4, "Read from your photo. Check every amount before saving.", "Not matched: a pinch of nutmeg…" |
| `08-photo-unreadable.png` | A photo with no recipe: "We couldn’t read a recipe in that photo. Try again with the page flat and in good light." |

## What's built

- **Add a recipe:** the prototype's three options in order. Write your own is unchanged.
- **Paste a link:** the prototype's sheet and checks ("Paste a recipe link first.", "That doesn’t look like a link…"). "Import recipe" becomes "Importing…" (disabled, still focusable) while it runs.
- **Photo of a cookbook page:** "Take or choose a photo" opens the photo picker (on a phone's browser it offers the camera too). The photo is shrunk to 1,600 px wide and uploaded to the household's folder in a private Storage bucket, then read. Cancelling the picker does nothing. Becomes "Reading the page…" while it runs.
- **The draft:** opens in the editor unsaved, with the review note and any unmatched lines. Nothing is saved until Save recipe. If the import started from a day in Plan or from Tonight, saving puts it on that day as before.
- **Edge Functions** (`supabase/functions/`):
  - `import-link`: fetches the page (public addresses only, every redirect checked, 12 s and 3 MB limits) and reads its schema.org Recipe (JSON-LD, including `@graph` pages).
  - `import-photo`: reads the photo as the signed-in user, sends it to the Claude API (`claude-opus-5-5`, structured JSON output checked against a schema, server-side fallback if a request is refused), checks the reply, and deletes the photo whatever happens.
  - Shared parsing in `_shared/recipe-source.ts`, unit-tested in Jest.
- **Matching** (`src/domain/importing.ts`): amounts, units and names from each line; catalogue match with a confidence score (0.6 to match); unmatched lines listed, never guessed. Details in spec section 8.
- **Database:** `supabase/migrations/20261219000000_recipe_import.sql`: the private `recipe-photos` bucket (5 MB; JPEG, PNG, WebP) with household-only policies. Tests in `supabase/tests/recipe_photos.test.sql` (11).
- **Deploy:** the deploy workflow now deploys both functions. The Anthropic API key is a Supabase secret you add once (docs/deploy.md, step 5). CI type-checks the functions with Deno.
- **Analytics:** `recipe_import_started {method}`, `recipe_import_succeeded {method, ingredients, unmatched}`, `recipe_import_failed {method, reason}`. IDs and counts only; no links or recipe text.
- **Preview:** both imports return the prototype's sample recipes (katsu curry, chicken & leek pie) after a short wait, through the same matching as real imports.

## Approved (17 Dec)

New copy (the prototype has no failure states for import):

- Failures: "We couldn’t open that page. Check the link and try again." · "We couldn’t find a recipe on that page. Try another link, or write it in yourself." · "We couldn’t read a recipe in that photo. Try again with the page flat and in good light." · "That took too long. Try again." · "Something went wrong. Try again."
- Unmatched lines: "Not matched: 2 tbsp mirin and 1 star anise. Add them with + Add ingredient if you need them." (one line: "…Add it with + Add ingredient if you need it.")
- Photo permission text (iPhone): "Choose a photo of a cookbook page so we can read the recipe." / "Take a photo of a cookbook page so we can read the recipe."

## Checks

- `npm test`: 413 pass (86 new: matching, page and photo parsing, the import sheets and flow). Typecheck and lint clean.
- `npx supabase test db`: 128 pass (7 files).
- Edge Functions served locally (`supabase functions serve`): link import from a recipe page and through a redirect; no-recipe page; a redirect to a cloud metadata address refused; private and malformed addresses refused; a 20-second page stops at 12 s with "timeout". Photo import end to end through Storage; refusal and "no recipe" replies give "unreadable_photo"; bad paths refused; no photos left in Storage afterwards. Both type-check with Deno 2.1.4.
- Playwright walkthrough (above) and the preview build: both imports work offline, no outside requests.
- Not tested here: a real Claude API call (the API isn't reachable from the build machine). Try one photo after adding the key.
