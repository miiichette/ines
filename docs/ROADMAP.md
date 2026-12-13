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
| **A tidier Planner: 0.4.6 and 0.4.7** (released) | The "Waiting for a day" block laid out one compact row per task, and a stray mark at the top of the Day page fixed | Nothing new |
| **The Planner as a space for tasks: 0.4.5** (released) | A paper-calendar Planner built around tasks: a Day page with "until your next appointment", a time strip, Now / Next / Later and a capacity line; "Plan my day" suggestions you accept one by one; a paper Week with load dots; a Month page of dots only; optional travel time for a "leave by" line. Appointments are typed by hand | Nothing new |
| **Tasks and time, step 3: 0.4.8** (released) | A focus window with a countdown for one step (or a whole task) at a time: Start, Pause, Resume, "Add 10 min", Done, "I'm stuck"; no sound; it stops by itself at zero and never counts overtime; the real time is saved only when the timer was used for at least a minute | Nothing new |
| **Tasks and time, step 4: 0.4.9** (released) | Learned minutes: each size switches to your own usual time after at least four finished steps of that size; Settings, Your times shows the starting guess against your usual time, lists every timing with Forget, and can forget them all (undoable) | Nothing new |
| ~~0.5 Reminders~~ **dropped** | You said you don't need notifications, so Inès will not send any. A soft chime at the end of a focus countdown was added instead (0.4.10). Pushing items into Apple's Reminders app is not planned: a web app cannot create them by itself. The Gmail attention widget was **dropped** at your request in 0.4.5 | Nothing |
| **The Private Garden, part 1: 0.5.0** (released) | A page for each day (saves as you type, optional mood and prompt), good things, intentions with "Make it a task", optional strip on Today, "A year ago today" (off). Journal pages stay out of search unless you allow it. Not end-to-end encrypted | Nothing new |
| **The Private Garden, part 2: 0.5.1** (released) | Seeds: things you want to grow in your life, with a stage (Seed, Sprouting, In bloom, Resting) you move yourself, and "Plant a first step" that creates a linked task. Ticking a step never moves a seed | Nothing new |
| **The Private Garden, part 3: 0.5.2** (released) | Letters to your future self (sealed until a date you choose; this is not encryption), with drafts saved as you type, and an optional "closing the day" evening step that only writes what you tick and never moves or deletes a task. Tomorrow’s first thing becomes tomorrow’s intention | Nothing new |
| **The Private Garden, part 4: 0.5.3** (released) | Looking back: a month page of your own words (good things, passed intentions, seeds that moved). Numbers off by default, never a score | Nothing new |
| **Quieter screens: 0.5.4** (released) | Explanations, reassurances and "optional" labels removed from the whole app; the journal page prompt and mood row fixed on a phone; the Garden privacy block removed | Nothing new |
| **The Library: 0.6.0** (released) | Books, manga, anime, series, films and your own kinds on a bookshelf with seven views; Currently with "+1"; search, filters and sorts; an item page with stars, review, quotes, collections and writing ideas; a year in review | Nothing new |
| **The Library, covers: 0.6.1** (released) | Upload your own cover picture, shrunk in the browser before it is saved; only a picture stored in the record can be a cover | Nothing new |
| **The Library, shelves first: 0.6.2** (released) | One shelf for each kind, Add as a button that opens a window, filters folded behind one button, counting by what is counted, cover names kept inside the cover, one arrow style for every dropdown | Nothing new |
| **The Library, reading an item: 0.6.3** (released) | Items open to read with an Edit button; Currently above the shelves | Nothing new |
| **My People: 0.7.0** (released) | A page for each friend: birthdays and yearly dates, a timeline (updates, milestones, memories with photos), gift ideas, days you chose to ask how something went; a Today card and Planner links; search; delete and restore together | Nothing new |
| **The Kitchen: 0.8.0** (released) | Recipes with photos and ingredients you type as plain lines, a servings stepper, a week of meals, a grocery list built from the plan (compatible units add up, different units never do, the pantry is left off), a pantry, a Today card for today's meals; search; delete and restore | Nothing new |
| **Not planned without your go-ahead** | Filling in covers and details from an outside service (it would send the title you type to a third party) | Your decision |
| **0.9 onward** | Home, Beauty, Finances, Celestial Room | Each is a separate release |

## Principles for later versions

- Ask before any new Google permission, and explain it first.
- Never copy or rewrite existing Google documents.
- Back up before changing how data is stored, and test upgrades on realistic old data before calling them safe.
- Nothing is postponed, hidden permanently or deleted on your behalf.
