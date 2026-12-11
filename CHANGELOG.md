# Changelog

## 0.1.2

- **Phone layout:** Today's list now comes first on a phone, the rooms are a compact grid below it, the energy buttons sit in one row, and the top bar is shorter. Opening a room scrolls its panel into view.
- Browser tests now always run against empty cloud settings, so they can never touch a real database. 14 browser tests.

## 0.1.1

- **Fix:** added `supabase/migrations/0002_grants.sql`. On a real Supabase project the app was refused with "permission denied for table records", because part 1 never granted the signed-in role access to the table. Permanent deletion now goes only through a checked function.
- The database tests now start from a stricter stand-in that does not hand out table permissions automatically, and a regression test proves the problem reproduces without part 2.

## 0.1.0

First installable version: the foundation.

- Single-owner private database setup (Supabase) with row-level security.
- Local-first storage on each device, with sync, offline queue and conflict copies.
- Backup and restore (one JSON file), recycle bin and undo.
- Today, with four shelves and eight rooms. Energy modes: Recovery, Normal, High energy, Adaptive (answered by you).
- Four atmospheres (Forest Library, Burgundy Academia, Rose Atelier, Moonlit Velvet), custom atmosphere editor with contrast warnings, text size, density, corner and motion settings.
- Inbox, quick capture, Ctrl/Cmd+K search.
- Installable app with offline support.

Not yet built: the rooms themselves, Google Calendar, Gmail, Drive, notifications. See `docs/ROADMAP.md`.
