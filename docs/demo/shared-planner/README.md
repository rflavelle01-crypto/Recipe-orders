# Demo: shared planner (two logins, one planner)

Web at 390 × 844, two separate browsers against local Supabase. The run is scripted end to end with no console errors.

| Step | Screenshot |
|---|---|
| Owner's Home: Household row | `01-home-invite-row.png` |
| Invite sheet: link, Copy, Reset | `02-invite-sheet.png` |
| Partner opens the link signed out | `03-join-signed-out.png` |
| Sign-in explains the invite | `04-sign-in-to-join.png` |
| Signed in: Join planner | `05-join-signed-in.png` |
| Partner lands on the shared planner | `06-partner-home-joined.png` |
| Owner sees both people | `07-owner-members-sheet.png` |
| A third person tries the same link | `08-link-used.png` |
| Owner removes the partner | `09-owner-after-remove.png` |

## Checks

- `npx supabase test db`: 54 tests (30 new). They cover: one live link; the link works once; links expire after 7 days; at most two people per planner; only the owner invites or removes; the invited person can leave and the owner can't; anyone already sharing a planner must leave it first; the joiner's solo planner is deleted; both people see each other's changes; a removed person sees nothing.
- `npm test`: 19 tests (6 new): join page states, sign-in hand-off, the own-planner warning, error messages, copying the link, and removing someone.
