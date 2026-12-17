# recipe-orders

## Design

- Spec: `docs/design/spec.md`. Prototype: `docs/design/meal-planner-design.dc.html`; its markup gives layout and copy, its `renderVals()` gives behaviour. On behaviour, the prototype wins; raise any difference.
- **Check the prototype before building or changing any screen.**

Non-negotiables:

- Build only what the design shows. Suggest extras; don't build them. No "select all" or "tick all" anywhere.
- One primary action per screen, in the bottom action bar above the tab bar; a secondary sits to its left in outline style.
- Mobile first at 390 px. Web first, then iOS from the same Expo codebase.
- Accessible as built: 44 px targets, labelled real controls, `aria-label`/`accessibilityLabel` on icon buttons, 4.5:1 contrast, toasts as live regions.
- Every feature is measurable: a feature isn't done until its analytics events fire.
- British English in all copy ("favourites", "Tuesday 10 Nov"). Copy matches the prototype word for word unless agreed.

## Stack

- Expo (Router, TypeScript strict) for web first, then iOS. Supabase (Postgres + RLS, Auth magic link, Storage, Edge Functions). PostHog EU for analytics, via `src/analytics` only.
- Domain rules are pure TypeScript in `src/domain`, unit-tested with Jest.
- Commands: `npm test`, `npm run typecheck`, `npm run lint`, `npm run web`.
