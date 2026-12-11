# Test report: versions 0.1.0 to 0.2.13

This report separates what was genuinely run from what was simulated and what has not been tested at all.
Nothing here was tested against a real Supabase project, a real Google account or an iPhone.

## Genuinely run (automated, in this repository)

| Check | Result | What it really exercises |
|---|---|---|
| Unit tests (Vitest), 9 files | 135 passed | Records engine, undo, recycle bin, energy-mode filtering, backup and restore validation, atmosphere contrast |
| Type check (`svelte-check`) | 0 errors, 0 warnings | The whole app |
| Production build | Succeeded | Includes the service worker (23 precached files) |
| Browser tests (Playwright, real Chromium, production build) | 74 passed (0.1.0: 13; 0.1.2: phone layout; 0.2.x: 11 for the Writing Room; 0.2.6 to 0.2.8: 12 for Characters; 0.2.9: 7 for Threads; 0.2.10: 6 for the Timeline; 0.2.11: 7 for multi-chapter threads and the chapter timeline; 0.2.12: 6 for Ask Claude; 0.2.13: 11 for the Study) | See list below. Local-only mode, no cloud |

Browser tests cover: opening on Today with an honest "This device only" badge; adding, ticking and reloading a task; Recovery hiding things without changing them and High energy bringing them back; a task added during Recovery staying visible; quick capture to Inbox, turning a note into a task, delete and undo; an unfinished capture draft surviving a reload; Ctrl/Cmd+K search opening the matching record; switching atmosphere and surviving a reload; backup download, wipe and restore; a broken backup refused with a clear message; no horizontal overflow at 390, 820 and 1440 px on Today, Inbox and Settings.

I also looked at screenshots of the real app (Forest Library, High energy, Recovery, and a 390 px phone width). I did **not** visually review the other three atmospheres in the real app, or tablet width.

## Simulated (not the real service)

| Check | Result | What it is not |
|---|---|---|
| Sync engine against an in-memory fake server | Passed (conflicts, offline, edits during an in-flight save, 620-record paging) | Not Supabase. Real network behaviour, latency and auth expiry are untested |
| Database setup file run on a local PostgreSQL 16 with a hand-written stand-in for Supabase's `auth` tables | Passed: first sign-up claims ownership, second refused, one user cannot see another's records, conflicts reported, purge only touches deleted rows, anonymous access denied, safe to run twice | Not a real Supabase project. The stand-in could differ from the real thing in ways I cannot see |
| Data upgrades (migrations) | Passed on **synthetic** old data written by me | No real legacy data exists yet, so I cannot call upgrades proven safe |

## Writing Room (0.2.0)

Covered by automated tests: creating a project and chapter and editing them across a reload; reordering with buttons; the shelf refusing `javascript:`, `data:` and similar links and opening good ones in a new tab with `noopener`; the first word count being a starting point and later ones showing the change; search opening a chapter; no horizontal overflow on any of the three tabs at 390, 820 and 1440 px; week boundaries (Monday start, year boundary, the March clock change); back-dating and deleting counts.

**Not tested:** two devices editing the same chapter at once (the general conflict-copy mechanism is tested with the simulated server, not with chapters specifically); very long manuscripts or hundreds of chapters; a project's records after restoring it from the recycle bin on another device.

**Found by the owner after release (0.2.0):** the stage board scattered a book's chapters out of order, the fifth column wrapped onto its own row, and the arrow glyphs rendered as coloured emoji on Windows. Fixed in 0.2.1; my own screenshots missed the last two because my test browser has different fonts.

**Stage colours (0.2.2):** every stage colour is tested at 3:1 or better against the page and the cards in all four built-in atmospheres, and text on a control tinted with each colour is tested at 4.5:1. Custom atmospheres you create use the dark or light colour set matching their light/dark setting, but their contrast against *your* colours is not checked. The colours are not yet changeable. Checked by eye: the list at 1280 px in Forest Library and Rose Atelier, and an iPhone-sized screen in Forest Library.

**Chapter word counts (0.2.5):** the count is typed in the chapter's window; the row only shows it. One browser test types digit by digit in that window without leaving the box and checks: the field is not reformatted while typing; a stray letter shows a message; the total above the list follows the typing while the window is still open; the number is saved after a short pause and survives a reload. Checked by eye at 1280 px and on an iPhone-sized screen in Forest Library only. In 0.2.3 and 0.2.4 the count was typed directly on each row; the owner did not like that and it was removed. Not tested: closing the tab in the middle of the short pause before a save (the app tries to save on the way out, but I could not test a real tab close); Windows and a real iPhone.

**Known gaps:** no drag-and-drop for chapters (dropdown and buttons instead); no cover images yet; a shelf item found by search opens its project on the Chapters tab, not the Shelf tab; the word count is typed by hand because Pages and Google Docs offer no way to read it.

## Characters and the wiki lookup (0.2.6)

**Automated, with a made-up wiki (simulated):** the browser tests answer the wiki's requests themselves from a fake address (`wiki.example.org`), so they never touch the internet. They cover: looking up a canon character, reviewing before saving, choosing likes and dislikes, the snapshot and the licence line surviving a reload, my own notes staying separate; every request going only to the wiki address, with only the typed name and chosen page in it; the wiki being unreachable (plain error, add by hand still works); bad wiki addresses refused before anything is sent (empty, http, an IP address, localhost, a port); several names at once with a name the wiki lacks and a skip; adding the same page twice being refused; editing, rewording and removing list lines; refreshing the snapshot without touching my notes; one of my own characters, filters, global search opening the character, deleting to the recycle bin; and no horizontal overflow at 390, 820 and 1440 px. The parsing code has 18 unit tests on small samples of wiki markup I wrote.

**Checked against the real thing (one-off, not part of the suite):**
- The parser was run on the real pages of four characters on one Fandom wiki, with real data fetched through a script. It produced sensible basics, appearance and personality text and a few like/dislike candidates per page. This found a bug (the wiki's own "Cite error" text leaking into the personality text), which is fixed and has a test.
- A real Chromium page loaded from a different address fetched that wiki's API directly and got a normal answer, so the browser is allowed to read it (CORS works for this wiki).

**Not tested:** any wiki other than that one (another wiki may be laid out differently or may refuse browser requests; the app then says so and you can add by hand); pages with unusual infoboxes; very long pages beyond the 30,000-character cap; Windows, Safari and a real iPhone; two devices editing the same character at once. Likes and dislikes come from a keyword match and will sometimes miss things or be wrong, which is why you choose each one. I looked at the real screens in Forest Library at desktop and phone width only, and found and fixed two problems that way (the wiki sections did not look openable, and long lines were cut off).

**Read-only view and Edit (0.2.7):** a browser test checks that the profile opens with no editable fields, that Edit shows them and the Delete button, that Done returns to reading, that "All 1" is spaced, and that text typed while editing shows in the read-only page and survives a reload. Overflow is checked at 390, 820 and 1440 px in both modes with a very long name and an unbroken long line. I looked at the read-only page at desktop and phone width in Forest Library only.

**Facts split by section (0.2.8):** found by the owner on the real screen: the whole infobox was shown as "physical description" and multi-value cells were glued together. I checked the real markup of one character page before fixing it. Unit tests cover multi-line values (line breaks, paragraphs, list items, references dropped) and the sorting, including an unknown label and "nothing lost". A browser test checks that height and hair appear under Physical description, that an occupation with two entries appears as two values under Profile, and that debut information is folded away. I looked at the result with that real page's infobox markup at desktop width in Forest Library. The sorting is by English label wording; a wiki in another language would put everything under Profile. Not tested on any other wiki.

**Threads (0.2.9):** unit tests cover the thread record (a title alone is valid; unknown fields are kept), the track of dots (planted, payoff only once paid, the span between, a removed chapter simply not shown, paid-before-planted), what a chapter plants and pays off (set-aside threads don't count), and the ordering. Browser tests cover: adding with only a title and the empty-title message; editing and planting; marking paid off with a chapter; the filters and their counts; reopening; a reload; the chapter window planting and paying off, and its link opening the thread; a thread about a character appearing on that character's page while open and disappearing once paid off; setting aside; a removed chapter being named plainly; global search opening the thread; the recycle bin; and no sideways overflow at 390, 820 and 1440 px with 60 chapters and a very long title. I looked at the real screens, filled with sample threads, at desktop and phone width in Forest Library only.

**Not tested for threads:** a very large number of threads; two devices editing the same thread at once; restoring a deleted chapter from the recycle bin and seeing its threads reconnect (the design relies on the link being kept, but I did not run that path); other atmospheres; Windows, Safari and a real iPhone.

**Ask Claude (0.2.12):** unit tests cover the prompt builder: the question, profile and "Avoid" list being present; events after the chosen arc being left out (and counted, and Claude being told not to use them), or everything included when there is no limit; the "is aware" and "also aware" tags, including ignoring ids that no longer exist; canon and my story kept apart in arc order; events with no arc or a removed arc marked as having unknown timing; the notes shown to the owner (no one marked aware, no timeline yet, no Always/Avoid lines, an unwritten question); sections switched off being absent; long notes, wiki text and threads being off by default and labelled when on; a pasted scene being fenced so it cannot read as instructions; each kind of question having its own wording; and identical options giving identical text. Browser tests cover: building a prompt from real notes and timeline events, stopping at an arc, the whole story, unticking a section, switching the kind of question, keeping what was typed when changing tabs, and copying (the clipboard holds exactly the visible text, checked with clipboard permission granted to the test browser); opening it from a character with that character chosen; the messages when the question or timeline is missing; the empty state with no characters; and no sideways overflow at 390, 820 and 1440 px with a very long name and an unbroken 2,000-character passage. I looked at the real tab, filled with sample data, at desktop and phone width in Forest Library only. **Not tested:** pasting into Claude itself (that happens outside the app, and I did not try it), how Claude answers the prompts, the clipboard on a real iPhone or in Safari (some browsers refuse clipboard writes; the app then selects the text and says to press Ctrl/Cmd+C, which I wrote but only exercised through the code path, not on a device), prompts of tens of thousands of words, and the other atmospheres.

**A defect found by the test suite (fixed in 0.2.12):** the first browser test ("add a task, tick it, reload") started failing after midnight in Paris, while it was still the previous day in UTC. It also failed on the already-released 0.2.11, so it was not caused by the new work. The cause was real: "done today" compared the UTC date of the completion time with today's Paris date, so for the first hour or two after Paris midnight a ticked task was missing from the Completed list (the task itself was saved as done). It affected every earlier version. Two unit tests (winter and summer) now cover it, and I confirmed they fail with the old line and pass with the fix. The browser suite passed 63 of 63 while still inside that window. Still open: if the app is left open past midnight, the date shown on Today only changes when you reload or reopen it.

**Threads in several chapters and the chapter timeline (0.2.11):** unit tests cover reading the planted-in list (the new list, the older single chapter, an empty list meaning none), the track for several plantings (planted dots, running bars between them, a dashed trail after the last one only while open, a payoff chapter, a set-aside thread stopping at its last planting, removed chapters not appearing), the "in play" counts per chapter, a chapter's plants and payoffs, and ordering by the earliest planting. Browser tests cover: adding chapters out of order and seeing them in book order, not offering a chosen chapter twice, removing one by its button, and a reload; the timeline cells (one per chapter, planted, running, trail, payoff, plain), the words said for screen readers, the in-play row before and after a payoff, the status filter applying to the timeline, the remembered view after a reload, a title opening the thread in the list; the empty-book message; a chapter's window planting more of an existing thread; and, at 390, 820 and 1440 px with 60 chapters and very long titles, that the page itself does not overflow while the timeline scrolls by itself and can be focused. I looked at the real screens with sample threads at desktop and phone width in Forest Library only. Not tested: hundreds of threads, two devices editing the same thread at once, other atmospheres, Windows, Safari and a real iPhone.

**Timeline (0.2.10):** unit tests cover the arc and event records (only text and side required, unknown fields kept), listing an arc and side in order, events with no arc or a removed arc being "not placed", filtering by a character, and which arcs count as later than the one reached. Browser tests cover: the empty state, typing arcs in, renaming and reordering them and a reload; adding events on both sides with an empty-text message; linking a chapter and choosing who is aware (names shown alphabetically); the chapter field being only for my own events; the character filter; the "reached" arc marking later arcs without hiding them and clearing again; moving an event to another arc and earlier in order; removing an arc and placing its event again; global search opening the event; deleting to the recycle bin; and no sideways overflow at 390, 820 and 1440 px with 12 arcs and very long text (also that the event window fits the screen). I looked at the real screens, filled with sample arcs and events, at desktop and phone width in Forest Library only.

**Not tested for the timeline:** hundreds of events; two devices editing at once; restoring a removed arc from the recycle bin and seeing its events reconnect (the design keeps the link, I did not run that path); other atmospheres; Windows, Safari and a real iPhone. Event order uses a number that is adjusted by the Move buttons; I did not test many moves in a row.

**Licence note:** the wiki states its text is CC BY-SA; the app shows that licence, the fetch date and a link on each profile. Other wikis may use different licences, which the app reads from the wiki and shows, but does not judge.

## The Study, part 1: administrative cases (0.2.13)

**Unit tests (19)** cover: whole-day date arithmetic and the neutral wording ("in 5 days", "3 days ago"); the three groups and their order (my move by nearest date, waiting by the date to ask again, done by most recent); what is due on Today (an ask-again date that has come, a next step whose date has come, a hard deadline within 14 days, or 7 in Recovery; a past deadline gets a neutral "date has passed" line; done cases never; Recovery keeps only deadlines); pasted document lists (bullets, numbers and ticks stripped, blanks and repeats dropped, caps); the sent / have / total count; history order and last contact; and the case and history records (an organisation or a few words is enough; bad dates refused; unknown fields kept).

**Browser tests (11, real Chromium, no network):** starting a case with an empty form refused kindly, the organisation pills only filling the organisation, a pasted list becoming a checklist with the repeat dropped and every item "Not yet" and no deadline invented, the status cycling Not yet → Have it → Sent → Not yet with the count surviving a reload, adding and bulk-adding documents without repeats; whose turn it is moving a case between the three groups, with the "ask again" date and a reload; history entries with kind, date and link (newest first), an unsafe `javascript:` link refused, links opening with `noopener`, removal with undo; reference numbers added, copied (clipboard permission granted to the test browser, and the clipboard checked), edited and surviving a reload; the next step becoming one real task on Today and never a second one, and the official-page field accepting only web addresses; the Today card showing only what is due (deadline first), Recovery keeping only the hard deadline and changing nothing, and a finished case never appearing; no card at all when nothing is due, and the Study door; global search finding a case by its reference number, deleting to the recycle bin and undoing; and no sideways overflow at 390, 820 and 1440 px with very long text.

**By eye:** I looked at the Study home, a case page and Today with sample cases at desktop and phone width, in Forest Library only. That found three things, now fixed: the top menu wrapped onto two lines on a phone once there were five items, each document took four stacked rows on a phone, and the long organisation name in the page heading made the whole page scroll sideways at 390 px (this last one was caught by the overflow test).

**What this is not:** the app ships no document lists, deadlines, amounts, eligibility rules or official addresses. Everything in a case is typed or pasted by the owner; the sample text in the tests ("Sample office") is invented. I did not check any official website, because none is built in.

**Not tested:** two devices editing the same case at once; restoring a deleted case from the recycle bin and seeing its history reconnect (the history entries stay in the bin's data, but I only tested undo straight after deleting, not a later restore); hundreds of cases; the other atmospheres; Windows, Safari and a real iPhone; the clipboard on a real iPhone or in Safari (the helper falls back to the old selection method, which I wrote but did not exercise on a device). If the app is left open past midnight, "today" on the Study and Today only changes when you reload.

## Phone layout (0.1.2)

Checked with Chromium emulating an iPhone 13 (390 px wide): page height, tap-target sizes (all at least 44 px) and screenshots. This is an emulation, **not Safari on a real iPhone**, so safe-area spacing, the on-screen keyboard and Home Screen behaviour are still unverified.

## Not tested at all

- Google sign-in, session refresh, and the 7-day sign-out behaviour of Google's "Testing" mode.
- Anything on Safari, iPhone, Windows or Firefox. Install to Home Screen. Offline use through the service worker (tests ran with the service worker blocked).
- The **deploy** half of the GitHub Actions workflow. Its first run (on GitHub's servers) passed the type check, 34 unit tests and the build, then failed to publish because GitHub Pages was not yet switched on for the repository. That is expected until SETUP stage 1, step 2 is done. A successful publish has not been seen.
- Keyboard-only navigation and focus visibility across the whole app, screen readers, and a full contrast audit of the rendered pages. Contrast **ratios of the four colour palettes** are tested numerically (all text pairings at or above 4.5:1), but that is not a substitute for an audit of the real screens.
- Large datasets in the browser (only the sync engine was tested with 620 records).
- Cross-device conflicts with two real devices.

## Bug found only on the real database (version 0.1.0)

- **"permission denied for table records".** The database setup file never granted the signed-in role access to the table. My local test stand-in granted it automatically, so all my database tests passed while the real Supabase project refused the app. Found by the owner on first real sign-in. Fixed in 0.1.1 with `0002_grants.sql`; the stand-in is now stricter and a regression test reproduces the original failure. Lesson: a passing simulated test does not prove the real service behaves the same, which is why the stand-in results above are labelled as simulated.

## Bugs found by the tests and fixed

- Choosing a backup or appearance file could silently do nothing (a file-picker handler cleared its input after waiting).
- Several toasts each offered **Undo**, but Undo only reverses the latest change. Now only the newest toast offers it.
- A missing space in the Recovery note ("a day.5 other things").
- Four smaller type and accessibility issues reported by the type checker.

## Known limitations and open issues

- **A change made within a few milliseconds before closing or reloading the page may still be lost.** The app writes to this device's storage at once (there is no delay in the code) and warns before closing while a save is in flight. Earlier I blamed a lost write for an occasional failure of the "atmosphere survives a reload" test. In 0.2.9 I found that the test itself was the problem: it read the page colour the moment the reload finished, before the app had applied the saved atmosphere. After fixing the test it passed 30 runs in a row (it had failed about 1 to 2 runs in 15 before, including on the previous version). That is evidence the cause was the test, not proof that no save can ever be lost if a tab is killed within a few milliseconds; I could not test that.
- `npm audit` reports 4 moderate issues, all in build tools (the service-worker generator's file-matching libraries). They are not shipped to your browser. The suggested fix is a downgrade of the PWA plugin, which I did not apply.
- The first Google account to sign in owns the app. There is no ownership transfer yet.
- No automatic backup exists yet, and the free Supabase database has none either.
- The rooms on Today are doors with a short note about what is planned. Only Today, Inbox, search, appearance and data tools work.
- "Adaptive" mode does not guess. Until you answer the check-in it behaves like Normal.

## Manual checklist for you

1. Publish the app (SETUP stages 1 to 4). Confirm the badge says **Saved** after signing in.
2. Create a task on your Mac. Open the app on your iPhone and confirm it appears. Edit it on both while one is offline, then reconnect: check that nothing disappears (a "conflict copy" may appear, by design).
3. Turn on airplane mode on the iPhone, add two notes, turn it off, confirm they sync.
4. Install to the iPhone Home Screen and confirm it opens full-screen.
5. Switch to each atmosphere and each energy mode on your phone and look for unreadable text.
6. Download a backup, then restore it on another device. Confirm the counts shown before restoring are plausible.
7. Sign out on one device and confirm the warning if there are unsynced changes.
8. Try Tab and Enter only (no mouse) through Today, and tell me where focus is hard to see.
9. Study: start a real case, paste a document list from a letter or an official page, set your own dates, and check that the Today card shows it on the day. Tell me if the wording of any line feels cold or pushy.
10. Study on your iPhone: type in a case page with the keyboard open, use the date pickers, and press Copy on a reference number to see whether it copies.
