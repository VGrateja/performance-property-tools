# Hub desktop (Performance OS) — feature note for the pp-os port

This note records hub desktop changes that the pp-os port must copy. It is not a full description of the hub.

Source of truth in the hub repo: `index.html`, the `APPS` list inside `ppOsDesktop()` (one entry per dock section, each with
its `tools` cards).

## Vault tools in alphabetical order (2026-10-14)

The Vault window and its dock fly-out list their tools A–Z by display name (`localeCompare`, case-insensitive). The list is
sorted once, right after `APPS` is defined and before anything renders, so card clicks (which look tools up by index) and the
fly-out use the same order. New Vault tools need no placement: they sort into place. Pins are unaffected (they resolve by
section and name).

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
