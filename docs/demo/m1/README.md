# Milestone 1 demo: foundation

Screenshots at 390 × 844 (2×), web, against local Supabase.

| | |
|---|---|
| Sign in (magic link) | `01-sign-in.png`, `02-sign-in-error.png`, `03-check-email.png` |
| Consent banner on first visit (web only) | `04-home-consent.png` |
| The five tabs | `05-home.png` … `09-usual.png` |

## What works

- **App shell.** Expo Router app with the 5 tabs (Home · Tonight · Plan · Recipes · Usual), each with its icon and label from the prototype. Header (eyebrow + 28 px display title, optional back and New buttons), action bar (one primary, optional outline secondary, disabled-but-announced state), toast (live region, Undo, 2.8 s / 5 s) and bottom sheet (handle, title, close, scrim). Tab dots are wired, waiting for the plan and draft stores.
- **Tokens and fonts.** `src/ui/tokens.ts` (spec section 5); Bricolage Grotesque 700 and Inter 400–700.
- **Analytics.** One typed module (`src/analytics`): every event in the brief is typed; properties are refused unless they're numbers, booleans or fixed values. PostHog EU; on web only after consent. `tab_viewed` fires on every tab switch. See `docs/analytics.md`.
- **Supabase.** Migration with all tables, RLS on every table, a trigger that blocks cross-household references, and `ensure_household()`, which gives a new user a household with the 8 starter recipes (with steps), the usual week and the regulars. Starter content is generated from the prototype's data (`scripts/gen-starter-sql.ts`).
- **Auth.** Email magic link (PKCE) on web and iOS (`mealplanner://auth/callback`). The session survives a reload.

Screens show "Built in milestone N." until their milestone.

## Checks

- `npm run typecheck`, `npm run lint`: clean.
- `npm test`: 13 tests (dates, analytics privacy guard, action bar, toast + Undo + `undo_used`, sheet, tab bar, `tab_viewed` on tab switch).
- `npx supabase test db`: 24 pgTAP tests for RLS and household bootstrap.
- End to end (Playwright, web): sign in → email from Mailpit → callback → Home → every tab → reload keeps the session. No console errors.
- iOS JavaScript bundle builds (`expo export --platform ios`). Not run on a device or simulator yet.

## Run it

```sh
npm install
npx supabase start            # local Postgres, Auth, Mailpit
cp .env.example .env          # paste the anon key printed by supabase start
npm run web                   # http://localhost:8081
```

Magic links arrive in Mailpit at http://127.0.0.1:54324.
