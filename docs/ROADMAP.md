# Roadmap

Each version is installable and usable on its own. The order was agreed with the owner: Writing first, then the Planner.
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
| **0.3.3 Google Calendar** (released, then **removed in 0.4.4**) | Two-way Google Calendar sync. It was never confirmed against real Google, and Google's rules (a re-approval about every 7 days in Testing mode, a tap about every hour) made it more upkeep than it was worth | Removed |
| **Tasks and time, step 1: 0.4.0** (released) | Steps with sizes (Quick, Short, Medium, Long: starting guesses in minutes), copy-and-paste "Break it down with Claude" (nothing is sent from Inès), things to buy, waiting steps, saved templates | Nothing new |
| **The calmer Planner: 0.4.2** (released) | One calm day list, Plan a task as the main button, Week kept, Month and Agenda removed, calendars manager moved to Settings (calendars were removed altogether in 0.4.4). No Google permission change | Nothing new |
| **Quieter Google: 0.4.3** (released, then **removed in 0.4.4**) | A quiet renewal of the Google connection. Reported not to work on your device | Removed |
| **Google Calendar removed: 0.4.4** (released) | All Google Calendar code, the colour-coded calendars and their Settings tabs are gone; events you typed stay; events that came from Google can be moved to the recycle bin in Settings → Data and backup | Nothing new |
| **The Planner as a space for tasks: 0.4.5** (next; mockup first, nothing built yet) | A calendar-like planner built around tasks and time: a short "Now / Next / Later" lane for today, a strip that shows the day as blocks sized to your estimates, "Plan my day" as a suggestion you accept or change, and dates from your other rooms (Study deadlines, follow-ups) as small chips. Appointments are typed by hand. Includes the focus countdown | Nothing new |
| **Tasks and time, step 3: 0.4.6** | A focus view with a countdown for one step at a time (Start, Pause, "Add 10 min", Done, no shaming when time runs out); real times saved only when you used the timer | Nothing new |
| **Tasks and time, step 4: 0.4.7** | Learned minutes: each size switches to your own usual time after at least four finished steps of that size; a page showing starting guess against your usual time; reset | Nothing new |
| **0.5 Reminders, and Gmail on hold** | Reminders from Inès itself (installed Home Screen app on iPhone, which Apple requires; needs a small server-side piece not designed yet). The Gmail attention widget is **on hold**: it needs a Google permission, and Google Calendar was just removed. Decide later | Notifications on iPhone need your tap to allow them |
| **0.6 onward** | Friends, Library, Journal, Kitchen, Home, Beauty, Finances, Celestial Room | Each is a separate release |

## Principles for later versions

- Ask before any new Google permission, and explain it first.
- Never copy or rewrite existing Google documents.
- Back up before changing how data is stored, and test upgrades on realistic old data before calling them safe.
- Nothing is postponed, hidden permanently or deleted on your behalf.
