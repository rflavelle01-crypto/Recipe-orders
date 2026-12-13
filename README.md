# Recipe orders: meal planner

Plan the week's dinners, take stock, shop and sort out what's missing. Web first, then iOS, from one Expo codebase.

- Spec: `docs/design/spec.md`. Prototype: `docs/design/meal-planner-design.dc.html`.
- Analytics: `docs/analytics.md`.
- Milestone demos: `docs/demo/`.
- Hosted web version and iPhone setup: `docs/deploy.md`.

## Develop

```sh
npm install
npx supabase start            # needs Docker
cp .env.example .env          # fill in the anon key that supabase start prints
npm run web
```

| Command | What it does |
|---|---|
| `npm test` | Jest unit and component tests |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npx supabase test db` | Database RLS tests (pgTAP) |
| `node scripts/gen-starter-sql.ts` | Regenerate starter content from the prototype data |
