# Preview build

A version of the web app you can open anywhere, including on a phone, without a Supabase project or signing in.

- **What it is:** the real app built with `EXPO_PUBLIC_DEMO=1`. It skips sign-in and starts with the prototype's sample recipes. It keeps changes on that device only and sends no analytics (no consent banner). Sharing a planner is hidden.
- **What it isn't:** the real service. Nothing reaches Supabase, and two people see separate data.
- **Build:** `npm run build:preview` writes `dist-preview/index.html`: one self-contained file (about 4 MB) with the code and fonts inlined. Screens are bundled in rather than loaded on demand, so it works from any host and any path.
- **Where it lives:** published as a private claude.ai link (owner only until shared from the page's share menu). Each milestone republishes it.

The hosted version for real use is still GitHub Pages plus Supabase: see `docs/deploy.md`.
