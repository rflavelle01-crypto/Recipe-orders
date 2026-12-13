# Recipe Orders (meal planner)

A household meal planner: plan the week's dinners, take stock of what's at home, and turn recipes into one shopping list for Tesco, Asda or M&S. It starts as a web app and will later become an iOS app from the same codebase.

The product flow is in `docs/weekly-loop.md`. Read it before building any screen.

## Product principles
- **Keep it simple.** No features that aren't needed, and no select-all shortcuts. If a feature isn't in `docs/weekly-loop.md`, ask before adding it.
- The app is built around a weekly loop: **Stock take → Plan the week → Shop → Gaps → start next week**.
- Tabs: **Home · Week · Recipes · Usual**. Switching tabs keeps your place in the loop. The app opens on Home.
- UK English throughout (colour, metric units, £).

## Tech stack
- **App:** Expo (React Native) + TypeScript + Expo Router. One codebase for web now and iOS later.
  - Use only libraries that work on both web and iOS. If something is web-only or native-only, put it behind a platform check.
  - Tabs use Expo Router's `(tabs)` layout.
- **Backend:** Supabase (Postgres, Auth, Storage, Edge Functions).
  - Data belongs to a **household**, so two people share the same weeks, recipes, stock and regulars.
  - Turn on row-level security for every table, scoped to the household.
  - Schema changes go in Supabase migrations, never as manual edits.
- **Recipe import:**
  - By link: read the page's schema.org `Recipe` JSON-LD in an Edge Function.
  - By cookbook photo: send the image to the Claude API from an Edge Function, and get back structured ingredients and amounts.
  - The user always reviews the result and chooses Save or Discard explicitly.
- **Analytics:** PostHog (EU cloud). Use `posthog-js` on web and `posthog-react-native` on iOS, both behind the same wrapper.
- **Hosting:** EAS Hosting (or Vercel) for web. EAS Build/Submit for iOS.
- **Secrets:** never commit keys. Use `.env` (gitignored) and EAS/Supabase secrets.

## Analytics rule (required)
Every feature and workflow must be measurable.
- All tracking goes through one typed module (`src/analytics/`). Never call PostHog directly from screens.
- Events are defined in a typed event map. A new event means adding it to the map and to `docs/analytics.md`.
- **Every new screen tracks a screen view, and every user action that changes data tracks an event.** A feature isn't done until its events are in place.
- Event names use `snake_case` past tense (`week_planned`), with properties for detail (`{ source: "photo" }`).
- Never send personal data in event properties (no names, emails or free-text recipe notes). Use IDs and counts.
- Analytics only start after consent on web (UK GDPR/PECR). The consent state lives in the analytics module.

## Supermarkets
Tesco, Asda and M&S have no public basket APIs. Version 1 produces a shopping list rounded to pack sizes, which the user can work through in store or online. Don't build scraping or basket automation unless asked.

## Working conventions
- TypeScript strict mode. No `any` unless there's a comment explaining why.
- Keep business logic (scaling, stock subtraction, rounding to packs, gaps) in pure functions under `src/domain/`, with unit tests.
- Small, focused commits and pull requests.
