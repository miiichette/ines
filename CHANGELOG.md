# Changelog

## 0.2.1

- **Chapters now open in book order** (a compact list, one row per chapter), with "By stage" as a second view. Your choice is remembered on this device. In the stage view, columns no longer drop onto a second row.
- **Add several chapters at once:** one title per line, in order.
- Arrow buttons are drawn as plain line icons, so they no longer turn green and blue on some computers.
- Chapter order is changed in the book-order view only.

## 0.2.0: Writing Room, first part

- **Projects:** fanfiction, original work or other, with a summary, a status and an optional words-per-day goal.
- **Chapters** on a board by stage (Ideas, Drafting, Drafted, Revising, Done). Move them with a dropdown and up/down buttons; no dragging needed. Each chapter has a summary, notes and an optional word count, and saves as you type.
- **Reference shelf:** links to the documents you already keep elsewhere (Google Docs, Drive folders, web pages) plus name-only entries for files that live on your computer, such as Apple Pages. Only `http`/`https` links are accepted. The app never opens, reads, copies or changes the documents.
- **Words:** you type the manuscript's total whenever you like; the change since your previous count becomes that day's words. The first count is a starting point, never a day's work. Back-dating or deleting a count keeps every change correct. No streaks, and skipped days stay blank.
- Writing is in the top navigation, in search (projects, chapters, shelf items) and in the Writing Room door on Today.
- No new Google permissions are used.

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
