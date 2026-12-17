# Milestone 8: Polish

Usual tab, the shop list without signal, an accessibility pass and iPhone checks.

| | |
|---|---|
| `01-shop-online.png` | The production website (served as GitHub Pages serves it) against local Supabase: the shop list, one item ticked |
| `02-reopened-offline.png` | The network cut and the page reloaded: the app opens from the phone, with "No signal. You’re seeing what’s saved on this phone. Shop ticks are sent when you’re back online." and the earlier tick kept |
| `03-shop-offline.png` | Two more ticks with no signal: no "Couldn’t save" message. A further reload without signal still shows them. When the network came back, all three were on the server and the note had gone |
| `04-usual.png` | The Usual tab (iPhone 15 size) |

## What's built

- **Usual tab:** the prototype's read-only week: "Your standards" · "Usual week", the intro line, seven day cards, Friday's "No meal needed · Nothing to buy" in amber. Loading and "couldn’t load" states as on Plan.
- **The shop list without signal:**
  - the plan, this week and the recipes open from the last copy on the phone when there's no signal, or when a request takes more than 12 seconds;
  - ticks on the shop list and the Home top-up list are kept on the phone and sent in order when the signal is back;
  - a note on every tab while offline;
  - you stay signed in when the app starts without signal;
  - the website itself opens without signal (a service worker keeps its files; it never stores household data);
  - signing out clears the copies.
  Other changes still need signal and say "Couldn’t save…" as before. Spec section 8a.
- **Accessibility:**
  - an audit script, `npm run build:preview && npm run a11y`: axe (WCAG 2.2 A and AA, plus best practice) on every screen and sheet (18 states), 44 px targets, keyboard use of sheets, 320 px width. It passes.
  - The sign-in, "Check your email", consent banner, join page, invite sheet and a toast were checked the same way against the live build.
  - Fixes: sheets are now named dialogs; the tap-outside area is hidden from screen readers; headers are banner landmarks; the focus ring shows for keyboard use only (it also showed after a tap before); the Tonight card, Update stock take and the Week step's days are named so they include the words on them (WCAG 2.5.3); sheets don't slide in when iOS Reduce Motion is on.
- **iPhone:**
  - text boxes on the website use 16 px so Safari doesn't zoom in when one is tapped;
  - in the iOS app, "Take or choose a photo" offers Take photo / Choose from library, and says how to turn camera access on if it's off.

- **Analytics:** `tab_viewed {tab: usual}` (already there) for the Usual tab; new `offline_copy_shown {view}` and `offline_ticks_sent {count}`.

## Approved (17 Dec)

New copy:
- Offline note: "No signal. You’re seeing what’s saved on this phone. Shop ticks are sent when you’re back online."
- iOS app only: "Take photo" · "Choose from library" · "Cancel"; "Camera access is off" · "To take a photo of a cookbook page, turn on Camera for Meal planner in Settings." with "Not now" / "Open Settings".

Changes from the prototype:
- Screen-reader names that include the words on screen: the Tonight card (replacing the milestone 6 labels), Update stock take, and the Week step's days ("Monday: Nothing planned, Tap to add a dinner" rather than "Add a dinner for Monday"). Spec section 8a lists them.
- Text boxes on the website are 16 px, not 15 px.

## Checks

- `npm test`: 429 pass (16 new: Usual, the offline layer, the photo picker). Typecheck and lint clean.
- `npx supabase test db`: 128 pass (no database changes).
- `npm run a11y`: no problems. axe reports the Week step's day buttons, because it joins the text blocks inside a button without spaces; their names do contain every word shown, in order. The script lists this as a known case.
- Production website against local Supabase (Playwright): opens and ticks offline, nothing reaches the server while offline, three ticks arrive after reconnecting, no console errors.
- iPhone 15 emulation (screen size, touch, Safari user agent) on the preview: Usual, import, plan and shop by touch; 16 px text boxes; tab bar on screen; nothing scrolls sideways; no errors.
- iOS app: the JavaScript bundle builds for iOS; the generated iOS settings ask only for camera and photo access, with the agreed wording.

## Not checked here

Real Safari (WebKit isn't available on this machine) and the iOS app on a phone or simulator (needs a Mac). To try on your iPhone: open the hosted site in Safari, Add to Home Screen, turn on Aeroplane Mode in the shop, tick, then turn it off.
