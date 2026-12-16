# Inès

A private, personal sanctuary for life, writing and rest. One person, one account, your data in your own database.

**Version 0.17.0.** Today, Inbox, search, appearance, energy modes, backup and restore work, and the Writing Room has projects,
chapters, a reference shelf, word counts, characters (canon characters can be filled in from a wiki you choose) threads for foreshadowing and plot, a timeline by arcs, scenes inside chapters (who is in them, point of view, what happens, words, other ways a scene could go) a quiet "To check" list for threads and continuity, Ask Claude about a scene (a prompt you copy and paste yourself), and Today cards you can reorder and hide. The Study has administrative cases (who needs to move next, documents, history, reference numbers) and money (what you spent and earned each month, limits, bills and subscriptions, a forecast of what is left after the essentials, savings goals, debts and a spreadsheet download) and languages (Japanese and Korean kept apart: kana and Hangul charts with practice, your own words with a gentle review, grammar patterns, and a beginner starter course of about 500 words and phrases and about 50 grammar rules in each language, which you can remove). The Planner is a paper-calendar day page (until your next appointment, a time strip, Now / Next / Later), "Plan my day" suggestions you accept one by one, a week page and a month page of dots, appointments you type by hand (repeating ones too, with an optional travel time), and tasks can be broken into steps with sizes. There is no Google Calendar connection (it existed in 0.3.3 to 0.4.3 and was removed in 0.4.4). The Private Garden has a page for each day, small good things, intentions, seeds, letters to your future self, an optional evening step and a month page for looking back (journal pages stay out of search unless you allow it). The Library holds books, manga, anime, series, films and categories of your own on a bookshelf (spines, covers, tapes, posters, list or table), with progress, ratings, reviews, quotes, collections, your own cover pictures and a year in review. My People has a page for each friend (birthdays and other yearly dates, a timeline of updates, milestones and memories with photos, gift ideas, and days you chose to ask how something went). The Kitchen has recipes, a week of meals, a grocery list built from the plan and a pantry. The Dressing Room has routines by energy level and weekday with ticks for today, a product shelf with replace-by dates, a wishlist that says what you already own, looks, and beauty appointments. Home has your rooms (sizes, colours, materials, a budget), projects with their own tasks and before and after photos, things you have or want, an inspiration board for each room with colours picked from the pictures, and chores that come round again. The Celestial Room (the Stars page) has a log for readings you do with your own physical cards, a dream journal, and birth charts worked out in your browser, with a wheel, whole-sign houses and aspects. A chart explains itself in plain words: a short guide to reading it, what the Sun, Moon and Rising sign mean for the chart, a sentence for every placement and aspect, and a button that copies a prompt you can paste into Claude.

This repository holds only the app's code. It contains no personal data: your records live in your own private database
and on your own devices.

- Setup, step by step: [`docs/SETUP.md`](docs/SETUP.md)
- What was tested, and what was not: [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md)
- What comes next: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Version history: [`CHANGELOG.md`](CHANGELOG.md)

## For developers

```bash
npm install
npm run dev          # local app (works without any cloud setup)
npm test             # unit tests
npm run check        # type check
npm run build        # production build (BASE=/ for a root-hosted site)
```

Browser tests: `CHROMIUM_PATH=/path/to/chromium npx playwright test --trace off`.
Cloud settings go in `public/config.json` (Supabase URL and public anon key; never a secret key).
