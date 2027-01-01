# Hosted web version (iPhone Safari)

The app is hosted free on GitHub Pages at:

**https://rflavelle01-crypto.github.io/Recipe-orders/**

The capital R matches the repo name. Use it exactly, in Supabase too.

The database is a Supabase project. Every merge to `main` runs **Deploy web** (`.github/workflows/deploy-web.yml`). That workflow applies new database migrations, builds the website and publishes it.

## One-time setup

### 1. Create the Supabase project
1. Sign up at supabase.com and create a project. Pick the **London (eu-west-2)** region and save the database password somewhere safe.
2. Note the **project ref**: the part before `.supabase.co` in the project URL.
3. In **Project Settings → API keys**, copy the **anon / publishable** key. It's safe to be public; the database's row-level security protects the data.
4. In **Account → Access tokens**, create a token for GitHub Actions.

### 2. Point Supabase sign-in at the website
In **Authentication → URL Configuration**:
- **Site URL:** `https://rflavelle01-crypto.github.io/Recipe-orders`
- **Redirect URLs:** add `https://rflavelle01-crypto.github.io/Recipe-orders/auth/callback`

### 3. Let sign-in emails reach both of you
Supabase's built-in email only sends to members of your Supabase organisation, and only a few emails an hour. To email your partner too, either:
- **Recommended:** add a free email sender (for example Resend) under **Authentication → Emails → SMTP Settings**; or
- invite your partner to your Supabase organisation. This also gives them dashboard access.

New accounts are **invite-only**. Your partner signs up from the invite link you send (My setup → Invite someone to plan with you). Anyone starting a household of their own, **you included on a new project**, needs their email added first, after the first deploy: **SQL Editor**, then `insert into public.allowed_signups (email) values ('name@example.com');` (lower case). People who already have an account aren't affected.

### 4. Add settings to GitHub
In the repo: **Settings → Secrets and variables → Actions**.

| Kind | Name | Value |
|---|---|---|
| Secret | `SUPABASE_ACCESS_TOKEN` | the access token from step 1.4 |
| Secret | `SUPABASE_DB_PASSWORD` | the database password from step 1.1 |
| Variable | `SUPABASE_PROJECT_REF` | optional: the project ref (`nvtgiunfrmabvatomlyn` is built in) |
| Variable | `SUPABASE_ANON_KEY` | the anon / publishable key. **Never** the secret or service_role key: this one goes into the public website |
| Variable | `POSTHOG_KEY` | optional: PostHog EU project key |

### 5. Let recipe import read cookbook photos (off for now)
Reading photos costs money each time, so it's "Coming soon" with a Request button, and this step can wait. To turn it on, follow the steps below and set `cookbookPhotos` to ready in `src/soon/ready.ts`.

"Photo of a cookbook page" sends the photo to the Claude API. It needs an Anthropic API key, kept as a Supabase secret so it never reaches the app or GitHub:
1. Create a key in the Claude Console (console.anthropic.com → **API keys**).
2. In Supabase: **Edge Functions → Secrets → Add new secret**, name `ANTHROPIC_API_KEY`, paste the key there.

Without it, "Paste a link" still works and photo imports show "Something went wrong. Try again." The app's own online search for ideas is off for now (`src/soon/ready.ts`), so it costs nothing; the sheet links to Google and BBC Good Food instead. To see how many people have asked for it, run `select feature, count(*) from public.feature_requests group by feature;` in Supabase's SQL Editor. When it's on, the same key runs it; if it can't run, the app says why (key missing or not accepted, no credit, or web search turned off in the Claude Console). Each search costs roughly 10 to 30 US cents (Claude plus up to two web searches). Each photo read costs a few pence on your Anthropic account. Each person gets 10 searches and 10 photo imports a day; photos are deleted from Storage as soon as they're read.

### 6. Turn on GitHub Pages
**Settings → Pages → Build and deployment → Source: GitHub Actions.**

### 7. Deploy
Merge to `main`; Pages only publishes from `main`. Then watch **Actions → Deploy web**. The first run takes about 5 minutes.

## On iPhone
1. Open the address above in **Safari**.
2. Tap **Share → Add to Home Screen**. The app then opens full screen from its own icon.
3. Sign in. Open the email link on the same iPhone; if a browser tab opens, sign in once there too.

Then send your partner an invite from My setup → Invite someone to plan with you. They open it on their iPhone and sign in from there.

## Notes
- The site keeps its own files on each phone so it opens without signal (for the shop list in a supermarket). After a deploy, the new version loads the next time the app is opened with signal.
- Use the Home Screen icon rather than a Safari tab: Safari can clear a website's saved data after 7 days without a visit, but not a Home Screen app's.
- Each deploy also updates the Edge Functions: the two recipe imports (`import-link`, `import-photo`) and dinner ideas online (`dinner-ideas`, which uses the same `ANTHROPIC_API_KEY` and Claude's web search tool; web search must be allowed for the key's organisation in the Claude Console).
- Join links such as `/join/…` return a 404 status from GitHub Pages but still load the app. That's how single-page apps work on Pages.
- Local check of the production build: `EXPO_BASE_URL=/recipe-orders npx expo export --platform web`, then serve `dist` under `/recipe-orders`. Local Supabase already allows `http://localhost:8090/recipe-orders/auth/callback`.
