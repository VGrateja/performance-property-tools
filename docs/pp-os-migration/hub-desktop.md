# Hub desktop (Performance OS) — feature note for the pp-os port

This note records hub desktop changes that the pp-os port must copy. It is not a full description of the hub.

Source of truth in the hub repo: `index.html`, the `APPS` list inside `ppOsDesktop()` (one entry per dock section, each with
its `tools` cards).

## Vault tools in alphabetical order (2026-10-14)

The Vault window and its dock fly-out list their tools A–Z by display name (`localeCompare`, case-insensitive). The list is
sorted once, right after `APPS` is defined and before anything renders, so card clicks (which look tools up by index) and the
fly-out use the same order. New Vault tools need no placement: they sort into place. Pins are unaffected (they resolve by
section and name).

## Two access levels: Dev and Admins (2026-12-29)

**1. What it is.** Only two kinds of people sign in to the hub now: the owner (Dev) and the data team (Admins). The access
screens are cut down to match. The owner's view-as menu offers Dev and Admin. The Groups panel lists Dev (every tool,
fixed) and Admins (one tick list).

**2. Why.** After the 2026-12-23 lock, seven group rows and a view-as entry per group describe people who can no longer open
the hub. The simpler option was to hide the extra rows in the panel and leave the rules alone. It lost for two reasons: the
Admins list would keep twelve "baseline" ticks that can only be changed on a row the panel no longer shows, and "View as:
Admin" would keep showing every tool instead of what the Admins see.

**3. Data.**

- Reads: `hub_groups` (the `admins` and `company_baseline` rows), `profiles`, `tool_roles`. Unchanged.
- Writes: `hub_groups.tools` on the `admins` row, from the panel (dev only, the existing policy). The panel stops calling
  `set_user_team`.
- Database change: `146_two_access_levels.sql`. It copies the baseline's ticks into the Admins row (two keys the Admins see
  today only through the baseline) and deletes the five group rows that nobody who can sign in belongs to. The
  `company_baseline` row stays: it is what a Staff-tier account sees, and the PDF renderer and the test accounts are Staff
  tier.

**4. Access.**

- Dev: every tool, as before.
- Admin tier: exactly the ticks on the `admins` row, whatever `profiles.team` holds. No baseline is added on top, so every
  tick is the owner's to change. If the row cannot be read, an Admin sees everything (fails open, as before).
- Staff tier: the baseline, as before. It is not listed in the panel.
- View-as: Dev or Admin only. "Admin" previews the Admins row; it used to show every tool.
- Edit rights do not change (`is_writer()`, `tool_roles`).

**5. The check.** `node scratch/two-levels/check.mjs` drives the home page against a stand-in database as each tier. It fails
in ten places on the code before this change. Then `npm run check`, `npm run smoke` and the signed-in staging check.

**6. What the OS port must copy.** Nothing: the Performance OS has its own roster and permissions. Traps found while
building:

- The baseline row cannot simply go. The PDF renderer is Staff tier and opens the deck builder, which the baseline grants.
- Migration 146 has to be applied before the page change goes live, or the Admins lose the two tools they only had through
  the baseline.
- The panel counts people by tier now (it cannot see which accounts are blocked), so an "Admins" count is the number of
  admin-tier profiles.
- Left in place on purpose: `profiles.team`, `set_user_team` and `getViewAsTeam()` (the deck builder still reads it).
  Nothing sets a group any more.

**7. Changelog** is at the foot of this note.

## Hub slimmed for the data team (2026-12-29)

The hub is now used by the data team only (see the 2026-12-23 section below), so three things built for company-wide use
were taken out.

**Removed**

- **The Arena.** The lobby and the five games (typing, chess, scrabble, skribbl, sudoku), their dock tile, section window,
  search entries, tool keys, pictures, scripts and feature notes. The games live in the Performance OS. The home page used
  to read the score tables on every open, for every person; it now reads no `arena_*` table at all.
- **Self sign-up and its approval screens.** The register form, the "Pending approvals" pill and window, and the code behind
  them. Registration had been switched off for months and nobody was waiting.
- **Client and guest shaping.** The locked cards, the blur styles, and the Client and Guest entries in the owner's
  view-as menu. Neither tier has members.

**Kept on purpose**

- **Every way an existing account signs in:** password, emailed one-time code, Google, the password-recovery link, and a
  saved sign-in. The one-time code was shared with registration but is also what an existing account gets when it signs in
  without a password.
- The "hub has moved" notice, the team link, the welcome step, view-as and group preview, and the Groups panel (its window
  frame still uses the `pending-modal` class names in `shared/common.css`).
- `isClient`, `isGuest`, `isLimitedUser`, `isViewOnly` and `getAccessLevel` in `shared/auth.js`: tool pages call them.
- The tier names in the database, RLS and the sign-up trigger.
- The dock's size rule: `--dock-tile` divides the screen by the number of tiles, so it went from 13 to 12.

**Two safety behaviours** (`_refusalFor` in `shared/auth.js`), at sign-in and when a saved sign-in resumes

- A profile that is not `active` (pending, rejected, anything else) is signed out, with "This account is not active. Ask the
  hub owner for access."
- A profile whose tier is `client` or `guest` is signed out, with "This account has no access to the hub." Without this, taking
  the guest screens away would have given such an account the staff screens.
- Both are judged only on a profile that was actually read. A lookup that fails (a network blip) signs nobody out, as before.
- The line shows on the sign-in form, so a device without the team link sees the "hub has moved" notice instead.

**Done in the database the same day (on the owner's word)**

- Migration 141 dropped four tables that nothing read or wrote: `os_announcements`, `os_events`, `runway_snapshots`,
  `rdp_civ`.
- Migration 142 deleted the five staff groups that had no tool ticked (`leads`, `au_staff`, `trust_team`, `finance_team`,
  `it_team`). Their five members became unassigned; nobody lost anything, since those groups granted nothing. Seven
  groups remain. The four other inactive groups carry a tool list and stay, for when one of those people is let back in.
- Migration 143 took the six Arena keys out of `hub_groups.tools` (the company baseline row and the admins row). Every other
  key kept its place.
- Migration 144 dropped the Arena's own database objects: 31 tables (every `arena_*` table but two, plus `scrabble_words`
  and `skribbl_words`), the 11 ranking and points views, and the 106 game functions. Nothing outside the games depended
  on any of them, so the drop used no `cascade`. A local backup of every row and every definition was taken first.
- Migration 145 dropped the last two, `arena_chess_matches` and `arena_typing_scores`. Migration 144 had held them back
  because the Performance OS had not been given that history (three chess matches, 31 typing runs); the owner decided it
  is not carried over, since the OS has its own, newer game data. No Arena object is left in the hub database. The OS copy
  job's on-demand game datasets (`--only=arena-...`) therefore have nothing to read here any more.

**Left as it is**

- Saved desktop shortcuts to a game stay in `desktop_pins`; the desktop skips a shortcut whose tool no longer exists. An old
  `#arena` bookmark opens the plain hub.

**How it was checked:** a headless browser drove the real login form before and after, against a stand-in database (right and
wrong password, one-time code, Google, saved sign-in, failed lookup, dead session, client, guest, pending, rejected,
suspended); a second check opened the signed-in home page with old group rows, old shortcuts and an old bookmark and found
no `arena_*` read and no missing file; `npm run check` and `npm run smoke` pass.

OS port: nothing to copy. This is hub-only.

## Hub restricted to the data team (2026-12-23)

The hub is closed to general staff, who now use Performance OS. Only the data team keeps access.

- **Login screen** (`index.html`): a signed-out visitor sees a notice ("The hub has moved to Performance OS") and a link to
  the OS, and no sign-in form. A tool address opened signed out lands on the same screen (`shared/auth-gate.js` already
  sends signed-out visitors to the hub root).
- **Team link:** the sign-in form appears only on a device that has opened the hub with `?team=1`. A small script in the
  page head stores `pp_hub_team` in localStorage and puts the class `pp-hub-team` on `<html>`. It is on `<html>`, never
  on `<body>`, so the body-class observer never sees it. The signed-in path is untouched.
- **The lock is on the accounts, not the page.** Every hub account except the data team and the service accounts (the PDF
  renderer and the test accounts) is blocked in Supabase Auth (`auth.users.banned_until` set far in the future), so it
  cannot sign in or refresh a session. The page only saves people a failed sign-in.
- **A saved sign-in that is no longer live** (`shared/auth.js`, `_initAuth`): a blocked person usually still has an old
  session saved in the browser. When the session check finds it dead, the hub reloads to the login screen if the tab had
  already revealed the hub from memory, and a tool page goes to the hub root. A live session whose profile lookup failed
  is left alone. Before this, such a visitor saw an empty hub or an empty tool page on the first visit.
- **To add a person:** clear the block on their account (`update auth.users set banned_until = null where email = ...`,
  run by whoever holds database access, on the owner's word), then send them the team link.
- **To take access away again:** set `banned_until` on that account.
- **Not covered:** a brand-new company address that signs in for the first time still gets an active account
  (`handle_new_user`, migration 089). Switching off new sign-ups in the Supabase dashboard closes that.

OS port: nothing to copy. This is hub-only.

## Changelog

- 2026-10-14: Vault tools sorted alphabetically.
- 2026-12-10: Dock sized for 13 tiles. The Performance tile (hub PR #44) was the 13th and pushed the row off the right edge, because `--dock-tile` in `index.html` divides the screen width by the number of tiles. A new dock tile needs that divisor raised.
- 2026-12-23: hub restricted to the data team: the login screen shows a "use Performance OS" notice and no sign-in form
  unless the device has the team link; all other accounts are blocked in Supabase Auth.
- 2026-12-29: hub slimmed for the data team: the Arena, self sign-up with its approval screens, and the client/guest screens
  are gone; accounts that are not active, or are client/guest, are refused at sign-in; the dock is sized for 12 tiles.
- 2026-12-29: two access levels. View-as offers Dev and Admin only; the Groups panel lists Dev and Admins only; an admin sees
  exactly the Admins ticks; the People tab has no group picker; migration 146 folded the baseline ticks into the Admins row
  and deleted the five other groups.
