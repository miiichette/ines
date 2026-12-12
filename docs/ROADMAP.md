# Roadmap

Each version is installable and usable on its own. The order was agreed with the owner: Writing first, then Calendar.
Health tracking was deliberately removed from the plan.

| Version | Contents | Needs |
|---|---|---|
| **0.1 Foundation** (released) | Records engine, sync, backup and restore, recycle bin, undo, energy modes, four atmospheres with a custom editor, Inbox, quick capture, search | GitHub Pages, Supabase, Google sign-in |
| **Writing Room, part 1** (released as 0.2.x) | Projects, chapters in book order with stage colours, reference shelf of links, word counts | Nothing new |
| **Writing Room, part 2a** (released as 0.2.6) | Characters: canon characters filled in from a wiki you choose (basics, appearance, personality as a snapshot), physical description, likes, dislikes, "Avoid", voice, how your story changes them | Nothing new. The wiki is contacted from your browser only when you press search |
| **Writing Room, part 2b** (threads released as 0.2.9, timeline as 0.2.10, multi-chapter plantings and the chapter timeline as 0.2.11, Ask Claude as 0.2.12) | Threads (foreshadowing, plot threads, open questions with planted and paid-off chapters, released), a per-arc timeline with canon and your own events side by side (released), "Ask Claude" as a copy-and-paste prompt built from your notes (released; nothing is sent anywhere). Locations and character relationships come next. Project cover images | Image storage design first for covers |
| **Study, part 1: administrative cases** (released as 0.2.13) | Cases with whose turn it is (my move, waiting on them, done), next step with dates, hard deadline, documents checklist from a list you paste, history, reference numbers, contacts, an official-page link you paste, search, and a quiet "from the Study" card on Today showing only what is due. Nothing is pre-filled: no document lists, deadlines or rules come from me | Nothing new |
| **Study, part 2: money** | Budgets, bills, subscriptions, forecast, savings goals. Case templates you save from your own finished cases. Uploading scans needs a storage design first | Image and file storage design |
| **Writing Room, part 3** | Scenes, plot threads, foreshadowing with payoffs, unresolved questions, alternative scene ideas | Nothing new |
| **Optional Drive picker** | Pick Google Docs through Google's own file picker, with a preview. **Needs a new Google permission, which I will explain and ask you about first.** | Your approval |
| **0.3.0 Planner, without Google** (released; 0.3.1 and 0.3.2 fixed the phone week view and iPhone date boxes) | Day, week, month and agenda views; events (all-day, timed, repeating with single-date changes); colour-coded calendars; task time blocks, deadlines, energy, repeating tasks; unscheduled list with free-gap suggestions and drag; turn a task into an event; Study dates as read-only reminders; Recovery shows appointments and rests heavier tasks | Nothing new |
| **0.3.3 Google Calendar, calendar choice in Settings from 0.3.4** (released; needs the one-time setup in SETUP stage 5, **not yet tried against real Google**) | Two-way sync of ordinary events while Inès is open (your browser talks to Google directly; no key on a server). Repeating events from Google are read-only in Inès; repeating events made in Inès stay in Inès. Never emails guests unless you tick it. Deleting in Google needs your confirmation | Google Calendar permission. Sync only runs while the app is open, and in Google's Testing mode the permission lapses every 7 days |
| **Tasks and time, step 1: 0.4.0** (released) | Steps with sizes (Quick, Short, Medium, Long: starting guesses in minutes), copy-and-paste "Break it down with Claude" (nothing is sent from Inès), things to buy, waiting steps, saved templates | Nothing new |
| **The calmer Planner: 0.4.2** (released) | One calm day list, Plan a task as the main button, Week kept, Month and Agenda removed, calendars manager moved to Settings. No Google permission change | Nothing new |
| **Tasks and time, step 2: 0.4.3** (next) | "Fit these into my week": suggested slots in your free gaps around your Google events, with gaps between steps; nothing moves until you accept | Nothing new |
| **Tasks and time, step 3: 0.4.4** | A focus view with a countdown for one step at a time (Start, Pause, "Add 10 min", Done, no shaming when time runs out); real times saved only when you used the timer | Nothing new |
| **Tasks and time, step 4: 0.4.5** | Learned minutes: each size switches to your own usual time after at least four finished steps of that size; a page showing starting guess against your usual time; reset | Nothing new |
| **Tasks and time, step 5: 0.4.6** | The permission change: read-only events plus a separate "Inès" calendar for time blocks, so Google's reminders reach your iPhone. **Needs your fresh approval in Google, and retires editing Google events from inside Inès. I will test that the two permissions work together before removing anything.** | Your approval |
| **0.5 Reminders and Gmail** | Reminders via Google Calendar first, then app notifications. A small Gmail attention widget (sender, subject, date only) | Gmail metadata permission. Notifications on iPhone need the Home Screen install |
| **0.6 onward** | Friends, Library, Journal, Kitchen, Home, Beauty, Finances, Celestial Room | Each is a separate release |

## Principles for later versions

- Ask before any new Google permission, and explain it first.
- Never copy or rewrite existing Google documents.
- Back up before changing how data is stored, and test upgrades on realistic old data before calling them safe.
- Nothing is postponed, hidden permanently or deleted on your behalf.
