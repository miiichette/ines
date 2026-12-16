# Changelog

## 0.17.0

**Arrange Today.** You choose which cards Today shows and in what order. No existing data changed and the database needed no change.

- **How.** "Arrange Today" sits above the cards. It opens a list of the nine cards (Today’s list, From your garden, Today’s events, From My People, Today’s meals, Care, Home, Money, From the Study) with Up, Down and Hide or Show on each. There is no dragging, so it works with a keyboard and a screen reader. "Done" goes back to Today. "Back to the usual order" restores the original order and shows every card.
- **Only the arrangement is saved.** Hiding a card does not touch what is in it, and a card with nothing to show today stays out of the way whether it is hidden or not. The list says "nothing today" next to a card that has nothing right now, so you know why a card you did not hide is missing.
- **Everything hidden** leaves one line, "Nothing is shown.", and the Arrange button, so there is always a way back. The room doors and the mode buttons are not part of this and stay where they are.
- **Synced like your other preferences**, so it follows you between devices, and it is in your backup. Two devices changing the arrangement at the same moment can overwrite each other.
- **Not built:** dragging, resizing cards, extra cards of your own, or different layouts for different modes. The four shelves in Today’s list (Today holds, I’d like to, Can wait, Looking forward to) were already there and are unchanged.

## 0.16.2

**Ask Claude about a scene.** The Ask Claude tab can now build a prompt about a whole scene instead of one character. No data changed and the database needed no change. Nothing is sent anywhere by Inès: you copy the prompt and paste it into Claude yourself, as before.

- **How to open it.** A scene window has an "Ask Claude about this scene" button. In the Ask Claude tab, "About a character" and "About a scene" switch between the two; the switch appears once the project has a scene.
- **Four questions.** Would they know this by now? Is it in character? What should I avoid? Does it fit the timeline? The first two need your own text in the box; the last two can be left empty.
- **What goes in.** The scene and what happens, everyone ticked in it (role, "Always" and "Avoid" lists, voice, how your story changes them), the threads in play at its chapter, and the timeline up to it. Each of the four can be switched off under "What goes in".
- **Left out on purpose.** Your own events shown in a later chapter than the scene are left out and counted ("1 later event is left out on purpose"), and so is canon in arcs after the one you choose. An event the scene names under "Timeline events it touches" is always kept, with a note if your book shows it later. Threads paid off before the scene, planted after it, or set aside are not listed.
- **Who knows what.** Each event says which of the people in the scene are marked aware of it, and who is not marked.
- **Privacy.** The text you type in the box is kept only in memory and is never saved. The prompt contains your own notes, so it says so under the copy button.
- **Not built:** nothing is checked or answered inside Inès, and there is no way to paste a scene in for a word count (you decided against that).

## 0.16.1

**To check.** The Writing Room has a new "To check" tab: a quiet list of things worth a second look, worked out from what you already typed. No existing data changed and the database needed no change. Nothing in it changes your story.

- **Threads.** A thread is listed when: it is marked paid off but has no payoff chapter; it pays off in a chapter before the first one that plants it; it still has a payoff chapter chosen while marked open; or it has been open for 8 chapters or more since it was first planted. The 8 is my own number, not a rule of writing, and it counts only chapters that are no longer just ideas. A thread that is only planted is not listed, and neither is one you set aside.
- **Continuity.** A scene can now name the timeline events it touches (a new "Timeline events it touches" part of the scene, shown once the project has events). Then two things can be listed: the scene comes before the chapter that shows one of your own events; or someone in the scene is not marked aware of an event that somebody else is marked aware of. A scene that names no event never produces a line, and canon events are never compared with chapters.
- **Wording.** Each line says what to look at ("has a payoff chapter but is still marked open"), never that something is wrong.
- **Fine as is, Set aside.** "Fine as is" hides one line. "Set aside" shows how many are hidden, and "Show again" brings one back. This is stored on the project, so it survives a reload and is in the backup. If the people involved in a continuity line change, it comes back as a new line.
- **Open** goes to the thread or the scene.
- **Not built yet:** Ask Claude about a scene (0.16.2).

## 0.16.0

**Scenes.** A chapter can now hold scenes. No existing data changed and the database needed no change.

- **Inside a chapter.** The chapter window has a Scenes section: add a scene by its working title, open it, and move it up or down with the arrows. A scene is deleted with a question first and goes to the recycle bin; a chapter's scenes go to the bin with it and come back with it.
- **One scene.** Title, chapter (a scene can move to another chapter), point of view (one of the people in the scene), who is in it (tap the names), what happens, words, and other ways the scene could go, where you can mark the ones you keep. It saves as you type.
- **Words add up.** If any scene in a chapter has a count, the chapter's words are the sum of its scenes' counts, and the window says how many scenes were counted. A scene with no count adds nothing. A chapter with no counted scenes still takes the number you type, and that number is kept (but not used) while scenes have counts. The project total uses the same numbers.
- **Who appears.** The chapter lists who is in its scenes, with how many scenes each, linking to their pages. A character's page says where they appear: how many scenes, in how many chapters, the first and the most recent, and the chapters in book order. Nothing is typed twice.
- **Search.** A scene is found by its title or what happens, and opens in its chapter.
- **Not built yet:** things to check (0.16.1) and Ask Claude about a scene (0.16.2). There is no pasting of scene text, as you decided.

## 0.15.0

**Reading a birth chart.** The chart page now explains itself, for someone who has not learned to read one. No data changed and the database needed no change.

- **How to read this.** A short guide at the top, closed to start: planets are the what, signs the how, houses the where, and aspects how two planets get along. It says to start with the Sun, the Moon and the Rising sign, and that the chart is a set of symbols for reflection, not predictions.
- **Start here.** The Sun, the Moon and the Rising sign come first, each with its sign, its degree and a sentence. With no birth time there is no Rising sign, and it is left out.
- **What each placement means.** A closed list with one sentence per placement, built from a short line for the planet, one for the sign and one for the house. For example: "Your feelings and need for comfort show up with curiosity and talk, quickly and changeably, in everyday life, learning and short trips." Without houses, the house part is left out.
- **Aspects.** Each aspect gets a line under it, for example "these two get along easily".
- **Copy a prompt for Claude.** One button builds a prompt with the placements, the houses and the aspects and asks for a gentle beginner reading. It holds no name, date, time or place, but nothing is sent anywhere by Inès: you paste it yourself.
- **The words are mine.** The planet, sign and house lines are traditional keywords that I wrote as one reasonable, widely shared set. Astrologers differ on some of them, and nobody has checked them. They can't be edited yet.
- **Not built:** your own notes under each placement, editing the meaning words, and readings of the aspects between two charts.

## 0.14.1

**Words and grammar rules in groups.** With 500 words and 50 rules in each language, one long list was too much. Both pages now show a list of topics that you open one at a time.

- **Words.** Phrases and greetings, Who, what, where, Numbers and counting, Time, Family and people, Verbs, Adjectives, Food and drink, Places and transport, Things and everyday life, Body and nature, Colours and directions, and Small words. Each header shows how many words are in it.
- **Grammar.** Sentence basics, Particles, Verbs and tenses, Irregular verbs (Korean only), Adjectives and describing, Asking questions, Wants and requests, Can, may and must, Joining sentences, Numbers, time and dates, Politeness and speech, and Sounds.
- **Closed to start.** Every group starts closed, so the page is an overview. Press a header to open or close it. "Open all" and "Close all" sit above the list. Only your own words and patterns start open, in "My words" and "My patterns" at the top.
- **Search and filters.** A search, or the Ready and Paused filters, opens every group that has a match and shows its name as a plain heading with the number of matches.
- **Where a word goes.** A word's group comes from its tags, so a word you add with no tags stays in "My words", and a word you tag "verb" or "food" moves to that group. A rule's group comes from its title, and a rule you write yourself is in "My patterns". Nothing new is stored, so editing a tag moves the word at once.
- **Editing does not make a row vanish.** A word or rule you have open stays where it was while you edit it. When you close it, if its group has changed, that group opens so you can find it.
- **Long groups.** A group of more than 100 words shows 100 and a "Show more" button, as the whole list did before.
- **No data change.** Nothing in the database changed.

## 0.14.0

**A much bigger starter course for Japanese and Korean.** The starter set from 0.13.0 was a taste. This is meant to cover the basics well enough to learn from, with nothing else.

- **Words and phrases.** 520 Japanese and 487 Korean (before: 47 and 46). They cover greetings and everyday phrases (including the ones you say before and after eating, and to be polite), who, what and where, numbers and counters, time (days, months, seasons), family, verbs, adjectives, food, places, transport, things, the body, nature, colours, directions, and the small words that join a sentence. Verbs say what kind they are, and the tricky ones carry a note (Japanese: かえる and はいる are う-verbs; Korean: the ㅂ, ㄷ, 르, ㅡ and ㄹ verbs).
- **Grammar rules.** 49 Japanese and 55 Korean (before: 5 and 7), each with examples. Japanese covers the particles one by one, the three kinds of verb, the ます, て, ない and た forms, plain speech, たい, adjectives, あります and います, telling the time and dates, counters, comparing, can, may and must not, giving and receiving, さん and お, and the sounds that change a word. Korean covers the particles, the 요 present and past, 안 and 못, will and want, requests and honorifics, 에서 and 에게, from and until, can, may, must and if, joining sentences with 고, 서 and 니까, describing a noun, the two sets of numbers and counters, the irregular verbs, casual speech, and why 합니다 is read "hamnida".
- **For someone who already has the first set.** The Words and Grammar pages show a small link, "Add the N new starter words" or "Add the N new starter patterns". It adds only what came after, and only what you don't have. A word of the first set that you deleted on purpose is never offered again. One Undo takes them all back, and the link does not come back after that. Someone who never took the starter set sees no link.
- **Order.** Your first words keep their places, and the new ones come after them, so a review teaches the first ones first.
- **Readings.** Japanese readings are made from the kana by the same code that checks them (with は, へ and を read wa, e and o where they are particles). Korean readings follow the Revised Romanization as the word is pronounced (합니다 is "hamnida").
- **No data change.** Nothing in the database changed.
- **Also fixed.** In the add windows (reading, dream, chart, word, pattern, recipe, product, look, routine, appointment, person, a memory on a person’s page, a meal in the week, library item, home thing), the cursor was moved to the first field 40 milliseconds after the window opened, even if you had already moved to a later field. On a fast tap-and-type, the first letters could land in the wrong field. It now moves only if you have not moved on. It showed up as a Celestial test that failed about once in ten runs; it passed 25 times out of 25 afterwards.
- **Not checked by a teacher.** I wrote all of it. The tests prove that it is consistent (every reading matches its kana, every field fits, no word is repeated), and I cross-checked the Korean readings and the Japanese kanji with two helper tools, which disagree with the official spelling in a known set of cases, so I reviewed every difference by hand. They cannot tell me that a sentence sounds natural.

## 0.13.0

**Languages: Japanese and Korean in the Study.** A third tab beside Cases and Money. The two languages are kept completely apart: a switch at the top, and each has its own scripts, words and grammar.

- **Review.** A gentle schedule for your words. After you answer, a word comes back in 1, 3, 7, 14, 30 or 60 days, depending on how well you knew it. There are no streaks and nothing is ever "overdue": words are only "ready". A session is 10 words with up to 5 new ones by default (you can choose 5, 10 or 20, and 0, 3, 5 or 10 new). "Not yet" brings a word round once more in the same session, and "Undo the last answer" takes the last answer back.
- **Scripts.** Hiragana and katakana charts (46 basic sounds, 25 with the small marks, 33 combined) and the Hangul letters (14 consonants, 10 vowels, 16 double and compound, and 140 syllables), all generated from the characters themselves. Practise a group or everything; mark characters shaky and practise only those.
- **Words.** Add your own words (word, reading, meaning, an example, tags, a Library item it came from), search them, pause them, edit them, delete them with Undo. A Library anime or book shows its words and offers "Save a Japanese word from this".
- **Grammar.** Patterns with examples and a note, yours to add and edit.
- **A starter set** of 47 Japanese and 46 Korean beginner words, and 5 Japanese and 7 Korean grammar patterns, each one added only when you press the button. They are marked "starter", and the unused ones can be removed in one step. I wrote them and they have not been checked by a teacher; please check them.
- **Listen.** A Listen button appears only on a device that reports a Japanese or Korean voice. Safari on iPhone is unreliable about this, so it may never appear there.
- **Search and commands.** Words appear in search; "Go to Languages", "Languages: add a word" and "Languages: review" are in the command list.
- **No data change.** New record types (`word`, `langnote`, `scriptprog`) use the generic records table. No database change is needed.
- **Not built.** Ready-made leveled word lists (JLPT has no official list; TOPIK has levels but no list I could verify), stroke-order animations, handwriting practice, dictionary look-ups, anything that sends text to another service, and a Languages card on Today.

## 0.12.1

**A fix for the Celestial Room's Add windows.**

- **Fixed.** The windows for adding a reading, a dream and a chart had no inner space: the content touched the edges, the title was cut off at the top, a sideways bar showed at the bottom and an error message had no styling. They now match every other Add window.
- **How it got through.** I wrote the three windows without the styles the others carry, and my checks looked at the pages but not at these three windows. I reported that I had looked at every screen, which was not true for them.
- **A new test** opens the three windows at phone, tablet and desktop width and checks the padding, that the title sits inside the window on the same row as Close, and that there is no sideways bar. It fails without the fix.

## 0.12.0

**The Celestial Room.** A place for your own readings, dreams and birth charts. There is no digital deck: you use your physical cards and type what you pulled.

- **Readings.** After a reading you add the day, the question, the cards in order (typed in one line, separated by commas, with "reversed" if it was), your interpretation and an "afterwards" note. A reading can have a spread name and a deck name. The cards can be reordered, given a position, flipped to reversed and removed. The 78 standard card names appear only as typing suggestions; nothing is drawn and no card images exist.
- **Dreams.** Dated pages with a title, text and tags. Tags that came back at least twice appear at the top, and tapping one filters the list.
- **Birth charts.** Type a birth date, time, time zone and place (as latitude and longitude). Inès works out the Sun, Moon, planets and Pluto, the Ascendant and the Midheaven in your browser, and shows a wheel, a table of signs, degrees and houses (whole-sign), and the aspects. A friend from My People can have a chart linked to their page, with a list of aspects between your chart and theirs. You can add or correct a placement by hand; these are marked "by hand". Only what you typed is saved; the planets are worked out again each time.
- **Honest limits.** Houses are whole-sign only. With no birth time the chart is worked out for noon and has no houses or angles. The place is typed as coordinates; nothing is looked up or sent anywhere. Years 1900 to 2100 only. Chiron, the nodes and other points can only be typed by hand. A clock time that never existed (clocks going forward) is refused with a message; a time that happened twice uses the first.
- **Checked against something other than itself.** The positions were compared with a separate astronomy library (PyEphem) on 14 dates between 1905 and 2087, and with known events (equinoxes, solstices, a new and a full moon, three planets turning retrograde); see `docs/TEST-REPORT.md` for the numbers. This is a cross-check, not a comparison with a chart website you use.
- **Quiet and private.** Search finds a reading by its question or cards, a dream by its title and a chart by its name, never the words you wrote inside. The Celestial Room is on Today as a door, in the menu (now two rows of seven on a phone) and in Ctrl/Cmd+K. Deleted pages go to the bin and can be restored.
- **Added a dependency.** `astronomy-engine` (MIT licence). It loads only when you open a chart, as a separate 49 KB file.
- **Fixed while building it.** Long sign names broke in the phone table; a card's row was four lines tall on a phone; the readings list ran sideways at 360 px; a test claimed Undo worked without ever pressing it.
- **Not built.** Moon phase, a transit journal, other house systems, place lookup, and a digital deck (by your choice).

## 0.11.0

**Study, part 2: money.** What you spent and earned, what is coming, and what is left after the essentials.

- **Money in the Study.** The Study now has two tabs, Cases and Money. Money has four parts: Month, Ahead, Bills and Goals. It is also behind a Money card on Today and in Ctrl/Cmd+K (Go to Money, add an expense, add income).
- **Month.** Move between months. It shows what came in, what went out and what is left over, where it went as thin ranked bars, the month's own list (edit each line, or delete it after a confirmation; deleted lines wait in the bin), and month by month. Categories are free text with a starter list.
- **Limits.** For a category, for the whole month, or for a project (all time, refunds taken off). A limit shows what is spent and what is left, and says "over" without any alarm.
- **Ahead.** Type your balance for a day. Inès rolls it forward with what you record after that. For this month, 30 days or 90 days it shows the essential bills coming, what is left after the essentials, and what is left if everything expected arrives. Things due that you have not marked yet are listed apart, and "Paid", "Received" and "Skip this one" record them. Actual and expected stay separate.
- **Bills.** Bills, subscriptions (with a total a month and a year) and expected income. Each repeats every N weeks, months or years, can end, be paused, and be marked essential.
- **Goals.** Savings goals with "Put in" and a monthly figure if you set a day; debts with "Record a payment", never below zero. Interest is not counted.
- **A spreadsheet.** "Download as a spreadsheet" gives a file made for French spreadsheet apps (semicolons, decimal commas, accents kept, formula-safe). I have not opened it in a real spreadsheet app yet.
- **Quiet on purpose.** Today and search show names and dates, never amounts. In Recovery, Today shows only essential bills due about now. Nothing is moved or changed for you.
- **Fixed while building it.** "Put in" and "Record a payment" offered an Undo that undid the wrong thing; a bill paid on the day you typed your balance was not counted; the Add window could take the first letters typed into another field.
- **Not built.** Bank connections, importing a spreadsheet, several accounts, scans or receipts, reminders, interest, and limits that differ by month.

## 0.10.0

**Home.** Your rooms, what is in them, projects, an inspiration board for each room, and chores.

- **A room of its own.** "Home" is in the main menu and behind the Home door on Today (the doors are now three across on a phone). It has five parts: Rooms, Projects, Things, Boards and Care.
- **Rooms.** A name, a photo, width, length and height in centimetres, a budget, paint and colours (a name and a colour each), materials, and placement ideas and notes. A room's page gathers its projects, things, board images and chores, each with its own add button that already has the room chosen.
- **Budgets add only what you typed.** A room (or project) budget adds up the prices of things you have ("spent") and things you want ("planned"), and says how many wishes have no price. Things marked Gone are left out. Nothing is guessed.
- **Projects.** A title, a room, a kind (Decorate, Upcycle, Repair, Other), where it is (Idea, Planned, Doing, Done), a budget, a link, notes, before and after photos, and a plain "Needs my landlord's yes" mark. No lease rules are built in. A project's tasks are ordinary tasks (shown on Today and in the Planner) linked to the project, made in one step; deleting the project keeps them.
- **Things.** Furniture and decor you have, want, or have let go: photo, room, project, sizes, material, colour, price, link, the day you got it and notes. "Got it" moves a wish to the things you have.
- **Boards.** One board for each room rather than one big gallery: add, replace, categorise (Layout, Colour, Furniture, Decor, Lighting, Plants, Other), caption and delete images, and link each to a room, a project, a thing and a web page. An image appears on its room, its project and its thing.
- **Picking colours.** "Pick colours" reads five main colours from a picture inside your browser (nothing is uploaded) and lets you keep any of them in the room's colours, once each.
- **Care.** Chores that come round again: every N days, weeks or months. "Ready" are the ones you have never done or whose day has come; the others are under "Later". "Done" records today. There are no streaks or counts, and a passed day is only a date.
- **Today** shows a "Home" card with up to three ready chores, in Normal and High energy and never in Recovery. It changes nothing by itself.
- **Search** (Ctrl or Cmd + K) finds rooms, things, projects, image captions and chores, and has commands for Home and for adding each of them.
- **Deleting a room** moves everything in it (things, projects, images, chores) to the recycle bin with it, and Undo or Restore brings back only what went with it. A thing deleted earlier on its own stays in the bin.
- **Pictures** are shrunk in your browser before they are saved: larger than a cover (up to 900 by 1200 pixels, under 190,000 characters) so a board image is worth looking at.
- **Menu.** The phone menu has twelve entries in two rows of six.
- **Your data.** Nothing changed. Five new record types (space, homeitem, homeproject, inspo, chore) are validated in backups; older backups restore as before. No database change.
- **Two test changes.** One older Kitchen test typed into the meal picker a moment after opening it, while the picker moves focus a few milliseconds later; it now waits for that focus first. One older Library test clicked outside the Add window before the window had finished opening, so the click did nothing; it now waits for the window to be visible. Both failed on some runs and passed every run after the change. Those timings are the most likely causes; I did not change how the Kitchen or the Library work.

## 0.9.0

**The Dressing Room.** Routines, a shelf of products, a wishlist and looks.

- **A room of its own.** "Dressing" is in the main menu and behind the Dressing Room door on Today. It has four parts: Routines, Shelf, Wishlist and Looks.
- **Routines.** A name, what it is for (Face, Hair, Body, Other), when (Morning, Evening, Any time), an energy level (Any, Low, High) and the weekdays it applies to (none ticked means every day). Steps are plain lines, and each can point to a product you own. Steps move up and down and can be removed.
- **Today's routines.** The landing shows the routines for today with a checkbox for each step and a status line ("2 of 4"). Ticks belong to one day: tomorrow starts clear, and there are no streaks or counts.
- **Energy levels.** For each area and time of day, the version that fits today's energy mode is shown: in Recovery a Low-energy version if you wrote one, otherwise the usual one. The routines that are not shown are kept untouched under "Show the other routines" and come back when the day does. Nothing is changed or deleted.
- **The shelf.** Products with a photo, brand, category (Face, Hair, Body, Makeup, Perfume, Other), kind of product, opened date, months after opening, printed expiry date, price, rating, favourite, notes, a link and, for perfumes, the notes in the scent. "Opened today" and "Used up" are one tap. A "Replace soon" card lists what is past or within 30 days. Search and category filters sit above the list, and "Not in a routine" shows what you own that no routine uses.
- **Replace-by dates** come only from dates you typed: the printed expiry date, or the opened date plus the months you gave, whichever is earlier. Nothing is guessed.
- **The wishlist.** Items you want, with a price and a link. When you already own something of the same kind (matched on the kind of product you typed, ignoring plurals and accents) the item says "You already have: …". "Got it" moves an item to the shelf. A total counts only the items that have a price and says how many do. "Buy again" on a used-up product puts it back on the wishlist.
- **Looks.** Style, outfit, hair and makeup ideas with a photo, notes and a link, filtered by kind.
- **Beauty appointments** are ordinary Planner events marked as beauty ones. They are listed on the landing and open on their day in the Planner.
- **Today** shows a "Care" card with the routines that fit this moment of the day, in every energy mode, and nothing when you have none.
- **Search** (Ctrl or Cmd + K) finds products (name, brand, kind, scent), routines and looks, and has commands for the Dressing Room, adding a product and adding a routine.
- **Deleting a routine** moves its ticks to the recycle bin with it, and Undo or Restore brings both back.
- **Menu.** The phone menu has eleven entries in two rows of six. Its labels get a little smaller on the narrowest phones so that none is cut off. File-picker buttons (Choose a photo) now centre their text like other buttons.
- **Your data.** Nothing changed. Four new record types (product, routine, routinelog, look) are validated in backups; older backups restore as before. No database change.

## 0.8.0

**The Kitchen.** Recipes, a week of meals, a grocery list and a pantry.

- **A room of its own.** "Kitchen" is in the main menu and behind the Kitchen door on Today. It has four parts: Recipes, Week, Groceries and Pantry.
- **Recipes.** Adding one takes only a title; you land on its page to fill in a photo, a category, servings, preparation and cooking time, an effort level (Easy, Some effort, A project), Favourite, ingredients, steps, notes, a link and a nutrition note (plain text; nothing is counted or required). Ingredients are typed one per line the way you would say them (`200 g flour`, `2 eggs`, `1 c. à soupe d'huile`, `1/2 lemon`, `a pinch of salt`); a line that cannot be read as an amount stays as plain text. The recipe opens to read, with Edit and Done as in the Library and My People. A servings stepper on the page scales the amounts on screen only; it never changes the saved recipe.
- **The recipe list.** Search finds a title, a category or an ingredient. Filters (folded away) offer Favourites, Low energy (Easy) and a category. Sort offers A to Z, Recently made, Quickest and "What I have", which lists the recipes by how many of their ingredients are already in your pantry.
- **The week.** One card for each day of the week, Monday first, with lunch and dinner and a button to add breakfast and snacks (the choice is kept on this device). "Add" opens a list of your recipes, ordered so that recipes you have never planned come first and then the ones you planned longest ago, each with how long ago it was last planned. You can filter by Favourites or Low energy, search, mark a meal as leftovers, give servings, or write something that is not a recipe. A meal can be removed with Undo.
- **Groceries from the plan.** "Add ingredients to groceries" puts the ingredients of the meals still to cook this week on the list. Amounts of the same kind add up (200 g and 300 g of flour become 500 g; grams and kilograms combine); different kinds never do (a cup of milk and 200 ml of milk stay two lines, and so do "2 eggs" and "a pinch of salt"). Amounts are scaled to the servings you planned. Ingredients you have in the pantry are left off and counted in the message. Leftover meals add nothing. A meal that has been listed is marked and is never added twice, so pressing the button again adds nothing. One Undo takes back everything the button did.
- **The list.** Type "2 kg potatoes" to add an item; it adds onto an open item of the same kind. Tick an item and it moves to a Ticked group; "Clear ticked" archives them in one step, with Undo. Each item shows which recipe it is for.
- **The pantry.** A plain list of what you have, with "Buy more" to put an item on the grocery list. The same item cannot be added twice.
- **Today** shows a "Today's meals" card only when you planned something for today, in meal order, in every energy mode. Nothing is shown just because the Kitchen exists.
- **Search** (Ctrl or Cmd + K) finds a recipe by title, category or ingredient, and a pantry item, and has commands for the Kitchen, adding a recipe, the week and the groceries.
- **Deleting a recipe** moves it to the recycle bin; the meals you planned from it keep their name (but are no longer links) and add nothing to the list. Undo or Restore brings the recipe back.
- **Photos** are shrunk in the browser before they are saved, as for the Library and My People.
- **Menu.** The phone menu has ten entries, two rows of five.
- **Your data.** Nothing changed. Four new record types (recipe, meal, groceryitem, pantry) are validated in backups; older backups restore as before. No database change.
- **A test change.** One older Garden test (seeds) reloaded the page right after a change; it now waits a moment first, because the write to the device is asynchronous.

## 0.7.0

**My People.** A page for each friend.

- **A room of its own.** "People" is in the main menu and behind the My People door on Today. The landing lists your friends as cards (photo or initials, name, nickname, how soon their birthday is), with a short "Coming up" list of dates in the next 30 days and days you chose to ask about something (six lines at most, the rest counted). Search appears once there are more than five.
- **Adding someone** takes a name and, if you like, a birthday written the French way (14/03 or 14/03/1992). You land on their page to fill in what you know.
- **A friend's page** opens to read, with Edit and Done as in the Library. It can hold a photo, a nickname, a birthday (with or without the year), other dates that come back every year, what is going on right now, how to reach them, favourite things, hobbies and interests, places they would like to visit, things they want or need, and notes. Parts left empty are not shown.
- **A timeline for each friend** with three kinds of line: Update, Milestone and Memory. What is still ahead is listed first (nearest first), then the past (latest first). A memory can carry a small photo, shown like a snapshot. An update or milestone can carry a day to ask about it; "Asked" marks it done.
- **Gift ideas** for each friend: add one, tick it when given, attach a link (only web links open). When a birthday is within 30 days it is said on the gift ideas, and the landing counts the ideas still open.
- **Today and the Planner.** Today has a "From My People" card with birthdays and other dates in the next 14 days and follow-up days that have come. In Recovery it shows only a date today or tomorrow and no follow-ups. The Planner's "From your other rooms" lists the same as small links that open the friend. Nothing is moved, postponed or hidden for good, and there are no scores, no "last spoke" counters and no rules about how often to get in touch: the only reminders are days you typed.
- **Search** (Ctrl or Cmd + K) finds a friend by name or nickname, and lines on their timeline and their gift ideas; each opens the friend. A friend in the recycle bin is not found.
- **Deleting a friend** moves their timeline and gift ideas to the recycle bin with them; Undo and Restore bring all of it back together. (A line you removed on its own earlier stays removed.)
- **29 February** is kept, and shown on 28 February in years that have no 29th.
- **Photos** are shrunk in the browser before they are saved (the same way as Library covers); only a picture stored inside the record can be a photo. Nothing is fetched from anywhere and nothing is imported.
- **Menu.** The phone menu is now two rows of five.
- **Your data.** Nothing changed. Three new record types (person, moment, gift) are validated in backups; older backups restore as before. No database change.

## 0.6.3

**Reading an item, and Currently first.**

- **Items open to read.** Clicking a book, anime or anything else in the Library now shows what you added as a page to read: cover, title, creator, year and kind, status, stars, Favourite and Again, tags, progress with a bar, where, started and finished dates, who recommended it, favourite characters, the link, your review, quotes, collections and writing ideas. Parts you left empty are left out. Nothing on it can be typed in or changed by accident.
- **Edit and Done.** "Edit" at the top right turns the fields on (the same form as before, at `#library/item/<id>/edit`); "Done" saves what you typed, including a review typed a moment ago, and goes back to reading. Deleting, rating, status changes and the cover picker are in Edit. Searching for an item opens it to read.
- **Currently is first again.** It sits right under the header, above search and the shelves. On a phone each item is one row with its buttons beside it, so the shelves are not pushed far down.
- **Your data.** Nothing changed.

## 0.6.2

**The Library, shelves first.**

- **One shelf for each kind.** Books, Manga, Anime, Series, Films and your own kinds each get their own shelf with a heading and a count, in every view except the table (which stays one flat list and writes the kind under the title on a phone). Sorting orders each shelf.
- **Shelves are the first thing you see.** The form no longer sits above them. "Add" is a button in the header and opens a window: pick a kind, type a title, press Enter, and it stays open for the next one with an "Added … Undo" line. Escape, Done or a click outside close it. A link to `#library/add` and "Library: add something" in search open the same window.
- **Filters are folded away.** Search, View and Sort stay in a row; the kind, the collection and the status chips sit behind one Filters button that shows how many are on. "Nothing matches" has a Clear button.
- **Currently moved below the shelves.**
- **Counting follows what is counted.** The "Counting" box is gone from the item page: the unit comes from the kind. The boxes are named after it ("On page", "Pages in all", "On episode", "Episodes in all"). Books get a page number box and no "+1"; episodes, chapters and volumes keep "+1"; a film has nothing to count. Typing a page number starts an unstarted book, and reaching the last page finishes it, as "+1" does.
- **Cover names stay inside the cover.** The text now scales with the cover and keeps clear of its frame, in every view.
- **Dropdown arrows.** Every dropdown in the app draws the same arrow, in the middle of the box, the same distance from the edge.
- **Your data.** Nothing changed.

## 0.6.1

**Your own covers.** Add a picture to anything in the Library.

- **Adding one.** On an item's page, "Add a cover" (or "Change cover") opens your photos or files. The picture is shrunk in your browser first (at most 360 by 540 pixels, saved as a JPEG of under about 90 KB) and stored inside the record. Nothing is uploaded anywhere. "Remove cover" puts the lettered cover back, and both have Undo.
- **Where it shows.** On the Bookshelf, Covers, Tapes and Posters views, in the page header and in the lists of Currently, collections and the year. Spines are always the colour and title, because a spine cannot show a picture.
- **A refusal that is plain.** A file that is not a picture says so and changes nothing. A picture too detailed to keep small asks for another one.
- **What a cover can be.** Only a picture saved inside the record. A web address or a script in a backup file is refused when you restore it, so opening your Library can never make your browser fetch something from outside. This is tested.
- **Backups.** Covers make your backup file larger (about 30 to 90 KB for each one that has a picture).
- **Smaller.** On a phone the item page's fields now sit two to a row.
- **Not built.** Filling in covers and details from an outside service. It would send the title you type to a third party, so it needs your go-ahead first.
- **Your data.** Nothing changed.

## 0.6.0

**The Library.** Books, manga, anime, series, films and categories of your own, on a bookshelf you can arrange seven ways.

- **Adding.** An "Add" button opens a short form: pick a kind (Book, Manga, Anime, Series, Film, or "Other" to name your own), type a title and a creator, pick Wishlist, Reading/Watching or Finished, press Enter. The form stays open for the next one, the new item is outlined for a moment, and Undo is on the toast. Your own kinds are offered from then on.
- **Seven views of the same things.** Bookshelf (covers standing on a plank), Spines (vertical titles), Covers, Tapes (video cases with a label), Posters, List and Table. The choice is remembered on each device. With no picture, a cover is the title set in type on a steady colour made from the title, with pale text that always reads well.
- **Currently.** What you are in the middle of sits at the top with its progress, a "+1" (page, chapter or episode) and "Done". Reaching the total finishes it and fills in the date, and Undo is on the toast. There are no goals, streaks or scores.
- **Finding things.** Search (title, creator, tags, characters, accents ignored), filters with counts (Currently, Wishlist, Finished, Paused, Dropped, Again, Favourites), a kind filter, a collection filter and six sorts (recently added, title, rating, creator, year, date finished). A filter that points at something that has gone never hides the shelf.
- **The page for each item.** Status, five stars, Favourite, Again (read or watch again), creator, year, kind, where, progress (what it counts, season, now, of), started and finished dates, tags, favourite characters, who recommended it, a link (only web links are offered), a review that saves as you type, quotes, collections and writing ideas. Changing the status only fills dates that are empty and never erases one.
- **Quotes.** Keep a line with where it was. Quotes are found by search and come back with the item if you restore it.
- **Collections.** Shelves of your own ("comfort rewatches", "to watch with friends"). Put things on them from the collection page or the item page, filter the Library by one, take things off. Deleting a collection asks first, keeps what was on it in the Library and can be restored.
- **Writing ideas.** "Make a writing idea" creates one note in your Inbox, in the writing room, that points back to the item, and opens it. The item lists the ideas it inspired.
- **Year in review.** Choose a year and see what you finished in it, by kind, with favourites and the full list. It uses the finished dates on your items, and it sets no goal and compares nothing.
- **Search and Today.** The command palette finds titles, creators, tags and quotes, and has "Go to the Library", "Library: add something", "Library: collections" and "Library: year in review". The Library door on Today opens it.
- **Not built on purpose.** Looking things up on an outside service to fill in covers and details is not included: it would send the title you type to a third party, so it needs your go-ahead first. Uploading your own cover picture is the next release.
- **Fixed on the way.** Two bugs the new tests caught before release: the add form vanished after the first thing was added to an empty Library, and deleting an item from its own page failed to leave the page.
- **Your data.** Nothing changed. Three new record types (things, quotes, collections) are added; old backups restore as before.

## 0.5.4

**Quieter screens.** The explanations, reassurances and "optional" labels are gone from the whole app, so layouts have room to be right. Nothing about what the app does changed.

- **The Garden.** The "Privacy, said plainly" block is removed, and so are the intro lines under each heading, the description under each bed on the landing, the notes under the stage names, the "Sealed is not encryption" note on Letters, the explanations on Closing the day, and "Closing saves too…" under Done. The landing is now just the beds, with a one-word status each.
- **The journal page on a phone.** The prompt is now a quiet italic line with a round refresh button beside it (44 px), so a long prompt wraps inside its own space and nothing is pushed upwards. The three moods are one row of three equal buttons. The "How is the day?" and "If you want a way in:" lines are gone. The "Saves as you type" chip is shown only when there is something to say (Saving, Saved or an error).
- **No "optional" anywhere.** Every "(optional)" and "Optional" label is removed (29 places across the Planner, Study, Writing Room, Garden and Ask Claude). A field that is required still says what is wrong if you leave it empty.
- **Help text removed everywhere else.** Intro lines under headings (Inbox, Study, Writing Room, Seeds, Ask Claude, Sign in), explanations of how a feature works (Planner, Plan a task, Plan my day, Month, Timeline, Threads, Your times, Characters), "Nothing was changed / nothing was moved" reassurances, long empty-state paragraphs (now one short line, or nothing), and hints under fields.
- **Things I removed that you may want back.** These were notices, not instructions, so tell me if you want any restored: the Study case note about passwords and bank numbers; the note in Data and backup that a backup is not encrypted; "Nothing is sent from Inès" in Ask Claude and Break it down; the Writing Room note that links never open or edit your documents; the line in the focus window saying a timing is only kept to learn your usual times.
- **Things I kept, on purpose.** Errors and warnings, confirmation questions before deleting or erasing, status lines (Saved, Synced, counts, "Showing 8 of 20"), the keys that explain symbols (Planner time strip, Month dots, Thread timeline), the colour-contrast result in Appearance, and one short line where text leaves the app: "Only the name you type is sent to that wiki." The Settings → Appearance reset keeps "Your data is not affected." because it sits next to a reset button.
- **Smaller fixes.** Links styled as buttons ("Not tonight", "Open today's page") are no longer underlined or misaligned. Settings headings have more room above them, which the removed text used to provide. The Ask Claude page no longer shows an empty "Your prompt" heading before a character is chosen. Looking back no longer shows an empty "A line from a page you starred" card.
- **Your data.** Nothing changed.

## 0.5.3

**The Private Garden, part 4: looking back.** A month page made only of your own words. Nothing is scored, counted against another month or sent anywhere.

- **A month page.** It opens on the month that just ended, or on this month when that one was quiet. It puts side by side the good things you noticed, the intentions that have passed and the seeds that moved that month, with a small link to the previous and next month. A month in the future is never shown.
- **A line from a page you starred.** Each journal page has a new switch, "Star this page: one line of it may appear in Looking back". It is off for every page. Only a starred page can lend anything, and only its first non-empty line (cut at about 220 characters). Pages you did not star never appear on the month page, even if you allowed them in search. The same month always shows the same line.
- **Numbers are off by default.** "Show a few numbers" adds one plain sentence (pages written, good things, seeds moved). It is never a score and never compared with another month.
- **A quiet landing bed.** The Garden landing has a "Looking back" bed that says "A month page is ready" when last month has something in it, and "Quiet" when it does not. It never counts as something you are behind on.
- **A kind empty month.** "Nothing from this month yet, and that is fine."
- **Two questions, if you want them.** "What do you want to carry into the next month? What would you like to leave in this one?" with a button to today's page. Nothing is written for you.
- **Search.** "Garden: looking back" is in the command palette. The month page adds no new records, so nothing new is searchable.
- **Your data.** One optional field was added to journal pages (starred). Old pages are untouched and count as not starred.
- **Not built:** a year-in-review. ("A year ago today" from 0.5.0 is unchanged: it still only appears on today's page, when you turned it on.)

## 0.5.2

**The Private Garden, part 3: letters to your future self, and closing the day.** Nothing is sent, scored or timed.

- **Letters.** Write a letter, choose the day it should open (it has to be after today) and seal it. A sealed letter's words are hidden everywhere until that day. **Sealing is a kindness to yourself, not encryption:** the letter is still in your database, and a backup file contains it. The page says so.
- **A draft is saved as you type** and comes back after a reload or on your other devices. An empty letter is never made.
- **On the day** the letter shows as "Opens today" or "Ready to open" and waits as long as you like. **Open it** shows the words. An opened letter can be **sealed again** for a later day. **Peek anyway** asks once and changes nothing in your data; it is forgotten on reload.
- **Deleting** a letter or draft asks first and goes to the recycle bin, which shows only the date it was written, never its title or words.
- **Closing the day (optional).** Three small things, all optional: set down what is still open (it only counts tasks planned or due today and says they stay where they are), one good thing from today, and tomorrow's first small thing. It writes **only the lines you ticked**, under whatever you already wrote on today's page (nothing you wrote is changed), and **never changes a task**. Tomorrow's first thing becomes tomorrow's intention, not a task, and it waits for its own day: it shows in a small "Waiting for its day" list, not as current or earlier. Closing with nothing ticked writes nothing.
- **Today stays quiet unless you ask.** Two new switches in Garden settings, both off to begin with: a quiet line when a letter is ready to open, and a quiet link from 18:00 to close the day. Neither shows in Recovery mode, and no notification is ever sent.
- **Search.** Letters appear in Ctrl/Cmd+K only if you allowed the Garden in search, and only by title, never by their words. "Garden: letters" and "Garden: close the day" are in the command palette.
- **Not built:** a letter can't be edited after it is sealed (open it first and seal it again). The evening step has no reminder.
- **Coming next:** a page for looking back (0.5.3).
## 0.5.1

**The Private Garden, part 2: seeds.** Things you want in your life, from small to big. Nothing is overdue, nothing is scored and nothing is deleted by itself.

- **A board of four stages:** Seed (just an idea), Sprouting (you have taken a first step), In bloom (you have it, or you did it) and Resting (let go of, for now or for good). A seed can rest for a year and wake up, or rest for good.
- **You move a seed yourself.** Each card has one gentle forward button (Water it, It bloomed, Let it rest, Wake it up), with an undo. **Edit** lets you rename it, change why it matters, or choose any stage directly. A seed always keeps a name.
- **Plant a first step.** This makes an ordinary task, linked to the seed, in one undoable action. It is the same task in your Planner and on Today, so ticking it there shows on the seed too. **Ticking a step never moves a seed by itself.** The seed only says "A first step is done. Water it, if it feels true."
- **Deleting a seed** asks first, goes to the recycle bin and can be undone. Its first steps stay in your tasks.
- **Search.** Seeds appear in Ctrl/Cmd+K only if you allowed the Garden in search (the same switch as for good things). "Garden: seeds" is in the command palette.
- **Not built:** seeds are not shown on Today, and a seed has no dates or deadlines.
- **Coming next:** letters to your future self (0.5.2) and a page for looking back (0.5.3).
## 0.5.0

**The Private Garden, first part.** A quiet place for a page each day, small good things and intentions. Nothing is scored, counted or graded, and nothing is sent anywhere.

- **A page for each day.** A plain text page that saves as you type, with an optional mood (Low, Okay, Good) and an optional gentle prompt. An empty page is never created. You can step to the day before or after, and delete a page (it goes to the recycle bin, which shows only its date, never its words).
- **Good things.** One to three small lines a day, with Remove and undo. Earlier ones are listed under a fold.
- **Intentions.** A few words for today, this week or this season. They step aside quietly when the period is over, and nothing is marked as failed. A new one for the same period replaces the old one on screen, and the old one stays under "Earlier intentions". **Make it a task** turns an intention into a task, and nothing becomes a task until you press it.
- **Private by default.** Journal pages are kept **out of search** (Ctrl/Cmd+K) unless you allow it, for one page or for the whole Garden. Good things and intentions are also out of search until you allow the Garden in search. The "Earlier pages" list shows dates and moods, never text.
- **Optional extras, all off to begin with.** Show your current intention on Today, show your latest good thing on Today (not in Recovery mode), and "A year ago today" on a page, which shows only the good things from that date in earlier years and a link, never your old words. In Recovery mode Today shows at most the intention.
- **It is not encrypted.** The Garden is protected by your sign-in like the rest of Inès, but it is not end-to-end encrypted. A backup file contains your journal, so treat it like a diary. The Garden page says this plainly.
- **Navigation.** There is a new Garden link in the top menu (two even rows on a phone, because seven places do not fit one row), the Garden door on Today now opens it, and "Garden: write today's page" is in the command palette.
- **A bug fixed on the Day page.** A very long place name on an appointment could push the Day page sideways on a phone. The text now wraps.
- **Coming next:** seeds, letters to your future self and a page for looking back (0.5.1 to 0.5.3).
## 0.4.10

**A soft chime at the end of a focus countdown.** Only a sound: no notifications, nothing sent anywhere. Nothing in your data changed.

- **What it sounds like.** Three gentle notes, made by the browser itself, so there is no sound file to download.
- **It is on by default, and it is your choice.** The window has a **"Chime when time's up"** switch, and Settings → Your times has the same switch with **Play it once** so you can hear it before you rely on it. The choice is kept on each device separately, so your phone and your computer can differ.
- **When it plays.** It is scheduled for the exact end when you press Start or Resume, so a tab in the background still chimes on time. Pause, Stop, Done and switching it off cancel it, and Add 10 min moves it. If the scheduled chime did not play, the once-a-second ticker plays it as a back-up, and never twice.
- **Limits.** Browsers only allow sound after a tap, so it is unlocked when you press Start, Resume or the switch. Only while Inès is open: a locked phone or a page the browser has put to sleep may stay silent, and on an iPhone the silent switch may mute it. The window and the tab title still say "Time's up" either way.
- **Roadmap.** You said you don't need notifications, so the planned "0.5 Reminders" is dropped from the roadmap.

## 0.4.9

**Learned minutes.** Inès now learns what a size really means for you. Nothing is timed unless you press Start, and nothing here is a score.

- **How it learns.** Each step you finish with the focus timer (at least a minute) keeps the minutes it took. Once a size (Quick, Short, Medium or Long) has **four** timed steps, Inès uses **your usual time** for that size instead of its starting guess. Until then the size keeps its guess. "Usual" is the middle value of your timings, so one timer you forgot to stop barely changes it.
- **Where you see it.** The size menus in the task window and in "Plan a task" show your minutes (Plan a task marks them "your usual"). The summary of a task's steps, the length of a new task made from a size, and the focus window use them too. The focus window says "a starting guess" or "your usual time" so you know which one it is.
- **Settings, Your times.** A table with each size's starting guess, your usual time and how many steps it is based on ("3 of 4" while it is still learning). Under it, "All timings" lists every saved time with a **Forget** link, and "Forget what Inès has learned…" clears them all after one question. Both can be undone. Forgetting removes only the saved minutes: your tasks, steps and notes are untouched.
- **What is never used to learn:** steps with no size, and whole-task timings. They are listed, and you can forget them, but they don't change a size.
- **Not in this release:** learning separately for buying versus doing, sound or notifications when time is up (0.5), and timings that follow you between devices while a run is in progress.

## 0.4.8

**The focus countdown.** One step (or one whole task) at a time, with a timer you can see. Nothing in your data changed, and nothing is timed unless you press Start.

- **Where "Start" is.** On each open step in the task window, next to a task on Today, and next to a task on the Day page. A task with steps starts its first open step (a step you are only waiting on is skipped). A task with no open step can be timed as a whole.
- **The window.** It shows what you are doing, how long you planned (from the step's size, or your own estimate for the task, or 25 minutes marked as a starting guess), a big countdown, a thin progress bar, and **Start / Pause / Resume**, **Add 10 min** and **Done**. The countdown is quiet: no sound.
- **When time runs out** it stops by itself at zero and says "Time's up. Need 10 more minutes, or are you done?" Nothing is counted past zero, so a timer you forgot cannot teach Inès that a step took an afternoon. "Add 10 min" carries on.
- **Closing the window keeps the countdown going.** Escape, the Close button and a click outside only hide it. A small pill at the bottom left shows the time and brings the window back. "Stop without saving" is the only way to throw a run away. The page's tab title shows the time too.
- **Done** ticks the step, then offers the next one (or, after the last step, asks whether the whole task is done: it never ticks the task by itself). A whole task is ticked the usual way, so a repeating task still plans its next copy.
- **The real time is saved only if you used the timer for at least a minute.** It is stored on the step (or the task) as whole minutes. It is only for the "learned minutes" step that comes next, it is never shown as a score, and it does not travel to the next copy of a repeating task or to a template.
- **"I'm stuck"** inside the window pauses the timer, and says so, and opens the same help as on Today. Parking the task from there ends the focus.
- **Coming back.** If the page is closed or reloaded during a run, it comes back **paused**, with only the time up to its last sign of life counted (closing the page is not working). This lives only on the device you used. What is stored is the task's id and some times, no text, and it is dropped after six hours, or if the task is gone.
- **Also changed.** The "Stuck?" help is now one shared component. Today's "Next step" skips steps you are only waiting on, to agree with Start (a task with only waiting steps left shows "Waiting: …"). A very long unbroken next step no longer pushes Today sideways on a phone.
- **Not in this release:** sound, vibration or notifications when time is up (notifications are 0.5), learned minutes (0.4.9), and timing that follows you from one device to another.

## 0.4.7

**Two fixes in the Planner, and some tidying of its code.** Nothing in your data changed.

- **The stray white mark** at the top of the Day page is gone. It was the small "Now" icon in the time strip's legend: it shared a name with the strip's "now" line, so it was pulled to the top of the page instead of staying in the legend. The legend now shows it where it belongs.
- **"Waiting for a day" is one compact row per task.** The title now gets the whole width of the row, so it no longer squeezes into three or four lines. Under it, on one line, are the minutes and energy on the left and a quiet "Give a time…" link on the right (still a full-size touch target). In 0.4.6 the button sat beside the title in a narrow column, which was worse. The label is now "Give a time…" instead of "Give it a time…".
- **Tidying.** I removed code left over from the old hour-by-hour grid (it was no longer used by anything) and the three tests that only covered it, and made the Planner compute a day's busy blocks once instead of in several places.

## 0.4.6

**A tidier "Waiting for a day" block** in the Planner. Nothing about how it works changed.

- Each task is now laid out the same way: a tick box, the title with its minutes and energy underneath, and "Give it a time…" below.
- The three filters (All, Low energy, 10 min or less) fit on one line. The last one used to say "10 minutes or less".
- The rows no longer show a "grab" hand, which was left over from the removed drag-and-drop.

## 0.4.5

**The Planner is now a space for tasks**, shaped like a paper calendar, from the mockup you approved. **Nothing in your data was changed or deleted.**

- **Day page.** A desk-calendar date block, and a line such as "47 min until Dentist. Leave by 14:00, in 17 min." Below it, a strip of the day (08:00 to 21:00, wider only when something falls outside) shows appointments, the trip before them, and each task as long as its estimate, with a "now" line. After that: **Now** (the one task due about now), **Next** (the following two things), **Later** (folded away behind a button) and **Any time that day** (tasks with a day but no time). Things that are already over today are folded under "Earlier today", never dropped. All-day items sit at the top. A line says how much planned time there is compared with a starting guess for your energy mode (Recovery about 30 min, Normal 2 h 30, High energy 4 h). Going over it only says so, and changes nothing.
- **Plan my day.** Suggests where the tasks waiting for a day could go on the day you are looking at. **Nothing moves until you press Accept.** Each suggestion also has **Another time** and **Not today** (it stays in your list), and **Accept all** plans everything in one step, which one Undo takes back. The gentlest tasks are offered first, nothing is placed in the past or on top of anything, a gap is left between things, and the trip before an appointment is kept free. A task with no length is assumed to be 30 minutes and the suggestion says so.
- **Appointments are typed by hand.** "New event" is now **New appointment**. A new optional field, **Travel time in minutes**, is only used to say when to leave. Nothing is looked up for you, and nothing is read from any calendar.
- **Week.** A paper page with one line per day, a few dots showing how full the day is (a rough guess from the time planned, with a word beside it), and **Move something here…** to give a waiting task to that day. The hour grid and dragging tasks onto it are gone. Nothing scrolls sideways.
- **Month.** A paper month page with only dots, never words, so nothing can spill across days: up to three dots for how many things, a ring for an appointment, a square for a date from the Study.
- **From your other rooms.** The Study's dates show on the Day page as small links that open where they live.
- **Recovery mode** still hides heavier tasks without changing them, and says how many are resting.
- **Dropped at your request:** the Gmail attention widget is no longer on the roadmap.
- **Not in this release:** the "Start" countdown on a task (that is 0.4.6) and learned minutes (0.4.7). There is no button for them yet.
- **Retired:** the hour-by-hour week grid and the agenda component. Old links to `#planner/agenda/…` open the Day page.

## 0.4.4

**Google Calendar and calendars are removed from the Planner**, as you decided after the quiet renewal did not keep you connected. **Nothing in your data was deleted.** Signing in to Inès with Google is a separate thing and is unchanged.

- **Gone:** the Google Calendar connection, its Settings tab, the status line in the Planner, the "G" marks, the "Make it in Google Calendar instead" and "Add to Google Calendar" links, the quiet renewal, and the colour-coded calendars (the Calendars tab and the Calendar choice in the event window). Events now all share one colour, the one the default used to have.
- **What stays:** events you typed, repeating ones included, the day list, the week, Plan a task and the steps with sizes.
- **Events that came from Google** stay as ordinary events you can edit. In **Settings → Data and backup**, a new section "Events that came from Google Calendar" shows how many there are and can move them all to the recycle bin in one step (it asks first; you can restore them from the bin; nothing in Google is touched). It disappears when there are none.
- **Old links** to `#settings/google` or `#settings/calendars` open Settings. A few small flags the Google connection left in your browser's storage are cleared when the app opens.
- **Your old backup files still restore.** The old calendar records and the extra Google fields are kept as unknown fields.
- **A line you can delete (optional):** `public/config.json` may still contain a `googleClientId` line. It is ignored now. SETUP.md explains the optional tidy-up in Google Cloud and your Google Account; none of it is required.
- **Dropped:** the earlier roadmap items that depended on Google Calendar ("Fit these into my week" around your Google events, a separate Inès calendar). The Gmail attention widget is on hold, because it needs a Google permission. Next is a mockup of the Planner as a space for tasks.

## 0.4.3

Quieter Google. **No new Google permission, and no change to what is synced.**

- **A quiet renewal.** Google's access pass lives in memory only, so after a reload or after about an hour it used to need a tap. Now, when the app opens and again shortly before the pass ends, Inès asks Google for a new one **without showing anything** (Google's documented `prompt: none` option). If Google still remembers your approval and you are still signed in to Google in that browser, the pass is renewed by itself and your calendar syncs. If Google refuses, nothing is shown: the status line offers Reconnect, and Inès **makes no more quiet attempts until you reload the page or tap Reconnect** (and never more than one every five minutes), so it cannot loop. A quiet attempt gives up after ten seconds.
- **What this cannot fix.** While your Google project is in Testing mode, Google makes you approve again about every 7 days. A quiet renewal cannot get past that. Whether Safari on your iPhone lets a quiet renewal through is **not known**: it is on your checklist to try.
- **A calmer status line.** Instead of "Google needs a tap to refresh" with a big button, the Planner shows one muted line, "Google Calendar · last updated 3 days ago", with a small **Reconnect Google** link. The time of the last sync is kept on the device (a plain time, nothing from Google). Real problems, such as changes that could not be sent, still show as before.
- **Add to Google Calendar** for a planned task. When a task has a planned day **and** a start time, its window shows a link that opens Google Calendar's own new-event form with the title, day, start, end (the task's minutes, or 30) and notes filled in. It asks Google for no permission and sends nothing from Inès. Press Save in Google; whether Google then reminds you on your phone depends on your Google Calendar's own notification settings. It is hidden when Google is not set up, or when the task has no time.
- **Dropped plan.** The earlier idea of a separate "Inès" calendar for time blocks (to push reminders to your phone) is no longer planned: it would only work while connected, so it would often fail quietly. The link above replaces it.

## 0.4.2

The calmer Planner from the mockup (agreed with you). This is the look and the removals only; **no Google permission changed**, and nothing about syncing changed.

- **The Planner opens as one calm day list.** Times down the page (all-day first), each with its title, what it is, and the place; Google events carry the small G. No grid, no hours to scroll through. Today's list also holds "Dates that have passed", with Today and Tomorrow buttons, exactly as before and still never changed for you. On other days a quiet line points to it.
- **Plan a task** is now the main button. It plans a task you already have or one you write on the spot, with an optional rough size (starting guesses: 10, 25, 45, 90 minutes), a day, and an optional time. **Find a free gap that day** looks for the first space between your events and tasks (08:00 to 21:00, and not in the past for today). **New event** is still there, as the quieter button next to it.
- **Week stays**, as the one extra view. On a phone it is still the grid with a list below.
- **Month and Agenda are gone from the menu**, and the month code is removed. Your events and tasks are untouched: they appear in the day list and the week. Old links to `#planner/month/...` or `#planner/agenda/...` simply open the day.
- **The calendars manager moved to Settings → Calendars**, with the colour dots and a **Show** tick per calendar (what the Planner's calendar chips did). The Planner no longer carries any calendar list. Calendars from Google are still chosen in Settings → Google Calendar.
- **The "Not scheduled" list stays** beside the day (under the week), with "Give it a time…".
- **What is lost:** the hourly time grid for a single day (the week grid keeps it), dragging a task onto a day in the day view (drag onto a day of the **week** still works, but there the list sits under the grid, so on a short screen the task and the day cannot both be seen; "Plan a task" and "Give it a time…" do the same without dragging), and the month overview.
- Spoken names in the day list now match the week grid ("Dentist, 09:30–10:15").
## 0.4.1

Fixes to every pop-up window (task, event, chapter, timeline event, capture, search).

- **One scrollbar, not two.** Long windows showed two nested scrollbars, and the outer one scrolled empty space. The window itself no longer scrolls; only its content does, in one place.
- **The title bar stays in view.** In the task, event, chapter and timeline-event windows, the heading and the **Done** / **Close** button stay at the top while you scroll, so you never have to scroll back up to leave.
- **Click outside a window to close it,** in every window. It works exactly like pressing Escape. In the task, chapter and timeline windows everything is already saved as you type, so nothing is lost. Quick Capture keeps its draft. A press that starts inside a window and ends outside (selecting text) does not close it.
- **The event window keeps what you typed.** It has a Save button, so closing it (outside click, Escape or **Close**) now **saves your changes** if there are any, instead of throwing them away. If it cannot be saved (no name yet, an end before the start) it stays open and says why. A quiet **Discard changes** link next to Close appears only when you have changed something, and leaves without saving. A window you opened and did not change closes at once, creating nothing. This changes what Escape and Close did before for events (they used to discard).
- Not changed: Delete in these windows still asks first, and the editable-then-Save behaviour of Google read-only events (they have nothing to save).
## 0.4.0

First of five steps towards planning around tasks and time (agreed with you: copy-and-paste breakdown, sizes with learned minutes, a countdown timer, events demoted in favour of tasks). This one is only the steps. Nothing is scheduled or timed yet.

- **Steps have a size.** In a task's window, each step can be Quick (10 min), Short (25), Medium (45) or Long (90). **These minutes are starting guesses**, not facts about you: a later step will replace them with your own usual times. Steps without a size are said, not guessed ("2 without a size"). The summary line shows what is left: "5 steps left · about 1 h 35 of work · 1 to wait for". Old steps keep working unchanged.
- **Break it down with Claude.** Press it in a task's window, optionally add a line of context, copy the prompt it builds, paste it into Claude yourself, then paste the answer back. **Nothing is sent from Inès**, and the prompt contains only the task's title and the line you typed. The paste-back reader accepts the format the prompt asks for (`Step | size | energy | type`), but also plain lists, bullets, numbering, checkboxes and markdown tables; it ignores headings and code fences, shortens anything over 300 characters, never adds a step that is already there, and stops at 50 steps per task. It tells you what it found before you add anything.
- **Buying and waiting.** A step can be a purchase ("Buy"), research ("Find out") or time that has to pass ("Wait": drying, delivery). Waiting is never counted as work and has no size. Purchases gather under **Things to buy**, with a Copy button.
- **Templates.** Save a task's steps as a template ("Redo a piece of furniture") and add them to any other task. Templates start empty: nothing is pre-written. Deleting one asks first and moves it to the recycle bin.
- Energy for each step (low, medium, high) is read from the paste and kept, but not shown yet; it will be used when steps are fitted into your week.
- Not in this step: splitting a step into smaller ones from the list (ask Claude again with the step as the task), scheduling steps, the timer, and learned minutes.
## 0.3.6

Direction agreed with you: **Google owns the events, Inès owns the day.** This is the first half (the second half, time blocks sent to Google, waits for your decision on one permission).

- **The month is a map, not a list.** Each day shows only its number and coloured dots (one per item, up to four, then "+N"). Calendar events use their calendar's colour, tasks and deadlines are hollow rings. Nothing is drawn across the cells any more, so long and multi-day events can no longer overlap or cut each other off.
- **Pick a day to read it.** Tap a day and its full list appears below the month: time, title, what it is, place. A multi-day event shows "Day 2 of 3". **New event** starts on that day, **Open this day** goes to the day view. Today is picked by default.
- **"Make it in Google Calendar instead"** in the New event window (only when Google is set up). It opens Google's own new-event form in a new tab with your title, date, time, place and notes filled in, for events that need repeats, guests or a video call. Close the Inès window without saving; the event shows up here after the next sync. The link is only an address: Inès sends nothing and asks Google for no new permission. Google documents no official format for this address (it is community-documented), so it could change; if it ever stops filling the form, it still opens Google Calendar.
- No change to what syncs or how.

## 0.3.5

- **Fixed: a restored backup was not saved to the device.** Restoring a backup file ("Restore into my data") showed "Restored N records", but the records were only held in memory: this device's storage refused them, so reloading the page lost them. The restore screen kept its records in a reactive wrapper that browser storage cannot copy. It now keeps plain records, and the store also copies whatever it is handed before saving. Found while testing the next change; reproduced in a real browser (the device storage stayed empty after a restore) and fixed (all records are there after a reload). A unit test models the wrapper and fails without the fix. If you restored a backup in an earlier version, check that your data is all still there; with a cloud connection, restored records were also sent to your database while the page stayed open, so they may be safe there.
- **The Planner's Calendars list is quiet.** Each calendar is one line: colour dot, name and an **Edit** button. **Edit** opens just that calendar's name, colour and Remove (which still asks first). The list was three lines per calendar and very tall with 13 Google calendars. The "New calendar" form is stacked and tidier, and the summary has an arrow.

## 0.3.4

- **Choosing Google calendars moved to Settings.** The calendar list was too much noise in the Planner. It now lives in **Settings → Google Calendar**, together with Sync now, deletions waiting for your decision, events that cannot be shown, and Disconnect. Google's address for it is `#settings/google`.
- **The Planner shows one quiet line** about Google, only when Google is set up: "Google Calendar · synced 09:58" with a **Sync now** button. If Google needs a tap to refresh, the line says so and offers **Reconnect Google**. If nothing is connected or no calendar is chosen, it links to Settings. A waiting deletion or an error is mentioned there too, with a link to decide in Settings.
- **Read-only calendars are collapsed.** Calendars you can edit are listed first. Holidays, birthdays and calendars shared with you sit under "Read-only calendars (N)", closed unless you have ticked one. Collapsed sections now show an arrow so they look openable.
- No change to what syncs or how. Still tested only against a simulated Google.

## 0.3.3

- **Google Calendar, two ways, while Inès is open.** In the Planner, a new Google Calendar panel connects your Google account, lists your calendars and keeps the ones you tick in step with Inès. **It needs a one-time setup (SETUP stage 5) and has not yet been tried against real Google.** It was tested only against a simulated Google (see the test report).
- **What it asks Google for:** the right to list your calendars and to view and edit events on your calendars. Not your email, not your files. Google's pass (about an hour) lives in memory only: it is never saved to storage or to the database, and "Reconnect Google" is a button because Google requires a tap to renew it.
- **What syncs:** timed events that start and end on the same Paris day, and all-day events (one or several days): title, date, times, place and notes. Times are sent as Paris time with the zone, so clock changes are Google's job. Guests, video links, colours and reminders in a Google event are never touched, and only the fields you changed are sent.
- **Repeating events:** simple Google series (daily, weekly, monthly, yearly, every N, until or count, with skipped and changed dates) are shown in Inès, **read-only**: change them in Google. Series Inès cannot show exactly (several weekdays, "second Tuesday", and so on) are listed under "not shown", with the reason, never approximated. Repeating events you make in Inès stay in Inès.
- **Read-only from Google:** invitations someone else organises, birthdays, focus time and similar, and calendars you can only read. They show, with the reason and a link to open them in Google.
- **No duplicates:** an event made in Inès is created in Google with an id derived from its own id, so a retry cannot create a second one; an event imported from Google always gets the same record id on every device.
- **Conflicts:** if an event changed on both sides, Google's version is shown and yours is kept as a separate copy marked "(my version)" that is never sent to Google. Nothing is overwritten silently.
- **Guests are not emailed** unless you tick "Let the guests know about my next change" on that event, for that change only.
- **Deleting is always confirmed.** Deleting a synced event asks: "Delete here and in Google", "Delete here only" (Google keeps it), or keep it. Something deleted in Inès by another route is listed in the panel and stays in Google until you press the red button. Something deleted in Google goes to Inès's recycle bin.
- **Visible state:** a small G marks events that are in step with Google; events without it exist only in Inès. The panel shows the last sync, what changed, errors in plain words, and an "N events are not shown here" list. Stopping sync or disconnecting never deletes anything in Inès or in Google.
- Failed or interrupted syncs lose nothing: the pass for reading changes is only remembered after a complete, successful run, and unsent changes are sent next time. If Google asks for a fresh start of a calendar, Inès reads it again from scratch without duplicating.
- Read window: the first read covers events from 60 days ago onwards. Older events are not imported.
- New optional field in `config.json`: `googleClientId`. Without it the panel says Google Calendar is not set up.
- Disabled form fields now look settled (slightly dimmed) but stay readable.
- Not here yet: reminders and notifications (0.4), repeating events made in Inès going to Google, editing a repeating Google series from Inès, events that run past midnight, Gmail.

## 0.3.2

- **The week view on a phone is the real week grid again**, with all seven days on screen at once, instead of the strip and list I put in 0.3.1. Nothing scrolls sideways, so the bounce is gone. Tap a day's heading to open that day. Because seven columns on a phone are narrow, text in the blocks is small, so a list of the same week sits under the grid. Events that overlap in time show as plain colour blocks (tap to open); their text is in the list.
- Browser test updated: the whole week is on screen at 390 px with all seven headings inside the screen, nothing scrolls sideways, and the same event shows in the grid and the list.

## 0.3.1

- **Week view on a phone no longer scrolls sideways or bounces.** On a narrow screen the week is now a strip of seven days (with dots for busy days) above a plain list of what is on each day. Tap a day to open it. Nothing scrolls inside a box of its own. On a tablet and a computer the whole week fits on screen; its box no longer captures the swipe at the edges (`overscroll-behavior: contain`), and the day columns are narrower so seven fit at tablet width.
- **iPhone date and time boxes no longer stick out of their card.** The Study case page (and the Planner and task editor) showed empty, too-wide date boxes on an iPhone. Date and time inputs now ignore the browser's built-in minimum width. **I could not test this in Safari or on an iPhone**, only in Chromium, where the problem never appeared, so please check the Study case page on your phone.
- Two new browser tests: the phone week is a strip and a list with no scrolling box, and the tablet week fits without sideways scrolling. (Superseded in 0.3.2: the phone week is the real grid again, see below.)

## 0.3.0

- **The Planner, a new page** (top menu, and "Open the Planner" on Today). Four views: **Day** (a timeline), **Week** (seven columns, Monday first), **Month** and **Agenda** (a plain list of the next 14 days). Arrows and "Today" move through time. The view you chose is remembered on each device.
- **This version does not use Google Calendar.** Everything you add lives in Inès, on your own devices through your own database, and the Planner says so. Two-way Google Calendar sync is the next big step. It will explain the permission it needs before asking for it.
- **Events:** all-day or timed, several days for all-day ones, a place, notes, and an optional calendar. Times are Paris wall-clock times; all-day events are plain dates, so they cannot slide to the day before or after. Deleting an event asks for confirmation and sends it to the recycle bin; Undo takes it back.
- **Repeating events:** every day, week, month or year, every N, with an optional end date. A monthly event on the 31st (or a yearly one on 29 February) is skipped in months or years that lack the date, not moved. For one date you can **change this one only** (name, time, place, notes, or move it to another day) or **skip this date**, and the rest of the series is untouched.
- **Calendars:** make your own colour-coded calendars (for example "Writing"), six colours, each with a name so colour is never the only signal. Show or hide a calendar with one tap; hiding only hides it here. An event with no calendar always shows.
- **Tasks in the Planner:** a task can have a **planned day** and an optional **start time** (a time block, shown with a dashed outline so it is never mistaken for an appointment), a **deadline**, an **energy** level you set yourself, and a **repeat**. "Not scheduled" lists tasks without a day, filterable by low energy or 10 minutes or less (only what you typed yourself, never a guess). **Give it a time** offers the first free gap today or tomorrow, or a day and time you choose. On a computer you can also drag a task onto a day.
- **Repeating tasks do not pile up.** Ticking one makes the next copy, planned for the next date after today, and hides it from Today until then. Both changes undo together. If you are late, there is one next copy, not a backlog.
- **Dates that have passed** (in the Agenda) lists open tasks whose planned day or deadline is behind you, in neutral words. Nothing is changed; each has "Today" and "Tomorrow" buttons to move it.
- **Turn a task into an event** (in the task editor): the event takes the task's planned day and time; the task is kept, ticked and linked, so it is not shown twice. Undo takes both back.
- **Recovery:** appointments always show. Tasks above the energy of the day are hidden, counted ("1 planned task is resting") and never moved or changed; they return when the mode changes. A **Today's events** card appears on Today in every mode when you have events.
- **Study dates appear as read-only reminders** (deadlines, next-step dates, ask-again dates you typed yourself). They open the case. In Recovery only hard deadlines show.
- Search (Ctrl/Cmd+K) finds events and opens them. "Go to the Planner" is a command.
- **Mark as done** and **Reopen** are now in the task editor, which also gained the planning fields.
- Behind the scenes: new record types `event` and `calendar`, extra optional task fields, and a store action that saves several records as one undoable step. No database change is needed (the generic records table holds them), so there is no new SQL to run. Old backups load unchanged, and new fields are optional.
- **Not here yet:** Google Calendar sync, reminders and notifications (0.4), changing one repeating *task* occurrence, task dependencies, subtasks beyond the existing steps, and dragging items that are already on the calendar (use the editor to change a day or time).
- Phone menu: six items now fit on one row at 390 px.

## 0.2.13

- **The Study, part 1: administrative cases.** A new **Study** page (in the top menu, and behind the Study door on Today). One case is one procedure with an organisation, such as the CAF, the MDPH, France Travail, the taxes or a bank. A case needs only an organisation or a few words to start.
- **Whose turn is it?** Every case is **My move**, **Waiting on them** or **Done**. The Study home shows those three groups, so what needs you and what you are only waiting for are never mixed. A case that is Done goes to "Resting" and is never deleted.
- **A case page** keeps, in one place: where things stand in your words, the next step with a date ("Do it by", or "Ask again on" while you are waiting), an optional hard deadline, a documents checklist, a history, reference numbers, contact details, notes and an official-page link. Everything saves as you leave a box.
- **Documents:** paste a list (from the official page or a letter) and it becomes a checklist, one per line, with repeats dropped. Each document has a status you press to change (Not yet, Have it, Sent) and a "where it is" note.
- **History:** one line each time something is received, sent or said, with its date and an optional link to the email or file. Newest first, so you never need to reread every email.
- **Reference numbers** with a Copy button, and a plain warning not to save passwords or full card or bank numbers: your data is encrypted in storage but not end-to-end, and backup files are readable text.
- **Put this step on Today** creates one real task linked to the case (never a second copy of the same step).
- **On Today**, a small "From the Study" card appears only when something is due: an "ask again" date that has come, a next step whose date has come, or a hard deadline within 14 days. **In Recovery only hard deadlines (within 7 days) show.** Nothing is moved, postponed or changed; the rest is simply resting in the Study. With nothing due, there is no card.
- Search (Ctrl/Cmd+K) finds cases by organisation, subject, summary, next step, notes, contact and reference numbers, and opens the case. Deleting a case sends it to the recycle bin and can be undone.
- **What is deliberately not here:** no document lists, deadlines, amounts, eligibility rules or official addresses are built in, because a wrong one could make you miss something. You paste the real ones. Not included yet: uploading scans, importing emails, push reminders, and money (budgets and bills, which is part 2).
- Small fixes found while building it: the top menu now fits on one row on a phone with five items, and the Study door on Today no longer says "Admin and money" before money exists.

## 0.2.12

- **Ask Claude, a new tab in each writing project.** It builds a question for Claude out of your own notes. **Nothing is sent from Inès:** you read the prompt, press "Copy this prompt", and paste it into Claude yourself. There is also an "Open Claude in a new tab" link, which is only a link.
- **Pick the question:** "Would they know this by now?", "Is this in character?", "What should I avoid?", "Does this fit the timeline?" or "Something else". Each has its own wording, and a short box for what you want checked (the line to check, the thing they would have to know, the plot point).
- **Pick the character and the point in the story.** The prompt includes their profile, their "Always" and "Avoid" lists, their voice and how your story changes them. The timeline stops at the end of the arc you choose (it starts at the arc your story has reached, if you set one), so **later events are left out and Claude is told not to use anything after that point.** Events not placed in an arc are included but marked as having unknown timing.
- **Who was aware:** every event line says whether the chosen character is marked as aware, and who else is. This is what lets Claude answer "would they know this by now?" from your notes instead of guessing.
- **The prompt tells Claude to work from your notes,** to say "not in my notes" when something is missing, to label anything it adds from its own knowledge of the source work, and to keep canon and your AU apart.
- **You choose what goes in.** "What to include" has ten ticks. Long things are off to begin with: your notes about the character, the wiki's own text (shown with its licence and labelled as the wiki's, not yours) and open threads. A short list above the prompt tells you what is missing or left out ("None of your events say who is aware", "1 later event is left out on purpose").
- **Opening it from a character:** the character page has an "Ask Claude" button that opens this tab with them chosen.
- What you type here is kept only in memory while the app is open, so switching tabs does not lose it. It is not saved in the browser, because the box can hold passages of your writing.
- **Fixed: a task ticked in the first hour or two after midnight (Paris time) did not appear under "completed today".** The app compared the UTC date of the tick with today's Paris date, and they differ between 00:00 and 01:00 in winter (02:00 in summer). The task itself was always saved as done; only the Completed list on Today left it out. It now converts the time to the Paris date first. The wiki "fetched" date and the backup file name had the same UTC-date habit and now use the Paris date too.

## 0.2.11

- **A thread can be planted in several chapters.** In a thread's Edit form, "Planted in" is now a set of chapter chips: add a chapter from the menu, remove one with its × button. They are always shown in book order ("Planted in Chapter 1, Chapter 3 and Chapter 4"). Threads made before this version keep their one chapter.
- **A chapter's window can plant more of an existing thread:** "This chapter hints at an existing thread" adds that chapter to the thread's plantings.
- **A chapter timeline for threads.** In the Threads tab, "Chapter timeline" (next to "List") lays your chapters out across the page, in book order, with one row per thread: a dot where it is planted, a solid bar while it runs between plantings and up to the payoff, a diamond where it pays off, and a dashed line from the last planting to the end of the book while it is still open. A bottom row, "In play", counts how many threads are active in each chapter; the chapter that pays a thread off no longer counts it. The status filters apply to the timeline too.
- Marks are also written for screen readers ("Planted here", "Still open"), the table scrolls sideways by itself (reachable by keyboard) without widening the page, and the thread titles stay in view while it scrolls. A thread's title opens it in the list.
- The List or timeline choice is remembered on that device only.
- A set-aside thread stops at its last planting, so it does not look unresolved.

## 0.2.10

- **Timeline, a new tab in each writing project.** One row per arc of the source work, with what happens in canon on the left and what happens in your own version on the right. Because your story is an AU from the start, there is no divergence marker.
- **You type the arcs yourself** (one per line, in story order), so they match the way you think of the source work. Rename them, move them earlier or later, or remove them; removing an arc keeps its events, which then appear under "Not placed in an arc" until you place them again (or restore the arc from the recycle bin).
- **Events need only a few words.** Press Add in a column and type. Open an event to say which arc and side it belongs to, which chapter shows it (for your own events), **who is aware of it** (a tick-list of your characters), and a note. "Move earlier" and "Move later" change its place within the arc.
- **"My story is currently at canon arc"**: choose the arc your story has reached. Later arcs get a dashed outline and a "Later in canon" label, so they stay visible and readable instead of being faded.
- **Show one character's view**: pick a character to see only the events they are aware of.
- Events are found by the global search (Ctrl/Cmd+K) and open directly. Deleting one sends it to the recycle bin.
- This page is story time. When you wrote each chapter stays separate, in the Words tab.
- Not yet: the copy-and-paste "Ask Claude", which will use this timeline and the "who is aware" lists.

## 0.2.9

- **Threads, a new tab in each writing project.** One list for everything you have promised the reader: foreshadowing, plot threads and open questions. A title is enough to start; you can say later where it was planted and where it landed.
- **Each thread shows a small track of your chapters in book order:** a filled dot where it is planted, a diamond where it pays off, and small dots for the rest, with the same facts in words underneath ("Planted in Chapter 1 · Paid off in Chapter 5"). The list is ordered by where each thread is planted; threads not planted yet come last.
- **Where it stands:** Still open, Paid off, or Set aside (for threads you decide to let go). Filters show how many are in each. "Mark as paid off…" asks which chapter pays it off (or lets you say you're not sure); "Reopen" undoes it.
- **Inside a chapter's window** there is now a Threads section: what this chapter plants and what it pays off (each a link to the thread), plus "This chapter plants something" and "This chapter pays something off".
- **Threads can be about characters.** Mark which characters in the thread's Edit form; a character's page then lists "Open threads about them" (only the ones still open).
- If a chapter is deleted, its threads stay and say "a chapter that was removed"; restoring the chapter from the recycle bin reconnects them.
- Threads are found by the global search, and deleting one sends it to the recycle bin.
- Fixed a test that sometimes read the page colour before the app had applied the saved atmosphere after a reload (see the test report).
- Not yet: the timeline by arcs and the copy-and-paste Ask Claude.

## 0.2.8

- **"Physical description" now holds only what they look like** (height, weight, hair, eyes, skin, build). The rest of the wiki's facts (kanji, alias, birthday, age, status, relatives, occupation, affiliation and so on) are in a separate **Profile** section. Debut chapters and voice cast are folded under "Debut and voice cast" inside it. The sorting is done by the wording of each label, so it works on any wiki; a label it does not recognise goes under Profile, and nothing is lost.
- **Several values in one field are no longer glued together.** "Jujutsu SorcererTeacher" is now two lines, and "Age 2829" is "28" and "29". Wikis separate them with line breaks, paragraphs or list items, which the parser used to flatten.
- **Characters you added before this release:** the sorting applies to them straight away. To get the separate lines, press Edit, then "Refresh the wiki snapshot". That replaces only the wiki part and never touches your own notes.

## 0.2.7

- **Each character now opens as a read-only page.** The name is large, with the one-line description under it and the wiki credit. "Avoid: out of character" comes first and is outlined, because that is what you look up while writing. Physical description, Likes, Dislikes, Always, Voice, "How my story changes them" and Notes follow. Sections you haven't filled in are left out, so the page stays short.
- **An "Edit" button turns the fields on; "Done" goes back to reading.** Refresh-the-snapshot and Delete only appear while editing, so they can't be pressed by accident. A character you just added by hand is empty, so it opens straight in edit mode.
- Fixed "All1" in the filter row: there is now a space ("All 1").

## 0.2.6

- **Characters, a new tab in each writing project.** Add characters from the source work (canon) or your own (original). Each profile has: name and one line about them, a physical description, likes, dislikes, "Always, true to them", "Avoid: out of character", voice and manner, and, for canon characters, "How my story changes them", plus free notes.
- **Add a canon character from a wiki.** Type a name and the address of a Fandom or other MediaWiki wiki (you type it once; it is remembered in your own data and the app contains no built-in wiki). Inès searches the wiki, you pick the page, and you see everything it found **before anything is saved**. Basics (the page's infobox), the Appearance section and the Personality section are saved as a read-only snapshot, kept apart from your own notes.
- **Likes and dislikes are suggested, not guessed.** Wikis have no such field. Inès offers the sentences that use words like "likes", "hates" or "favourite", and you choose Like, Dislike or Skip for each. It is a keyword match, so it can miss things or include wrong ones.
- **Several names at once.** Paste a list, review each result, skip any, or add one by hand if the wiki has no page.
- **Privacy.** Only the name you typed (and then the page you chose) is sent, from your browser straight to the wiki. Nothing goes through Inès's servers, nothing is sent until you press "Find on the wiki", and the wiki can see your IP address as any website you visit can. Wiki text is stored only in your own database, with a link back to the page, the date fetched and the licence the wiki states. Wiki text is shown as plain text and images are not copied. Only https addresses of real hostnames are accepted.
- **Refresh the wiki snapshot** replaces only the snapshot and basics; your notes are never touched. A page you already have cannot be added twice by accident.
- Every list is edited line by line; long lines wrap instead of being cut off. Rewording a wiki line makes it your own line (the "wiki" tag goes).
- Characters are found by the global search (Ctrl/Cmd+K) and open directly.
- Deleting a character moves it to the recycle bin.
- Not yet: locations, relationships between characters, "what they know and when", threads, the timeline and Ask Claude. They come next, in that order.

## 0.2.5

- **Word counts are typed in the chapter's window again.** The row shows the number but is not an editing field any more (this undoes the typing-on-the-row change of 0.2.3 and 0.2.4).
- **The total above the list changes by itself.** While you type in a chapter's "Words" box, the total follows every digit. The number saves about half a second after you stop typing and again when you click out of the box, so nothing needs a save step.
- A stray letter shows a message and the total keeps the last valid number.
- Empty counts show a dash on the row.

## 0.2.4

- **The total follows what you type.** The chapters total above the list changes with every digit, without waiting for you to leave the box.
- **Numbers save as you go.** A chapter's word count saves about half a second after you stop typing, and again the moment you click out of the box or press Enter. Nothing needs a separate save step.
- A half-typed mistake (a stray letter) no longer moves the total; the last valid number is used until you fix it. If a box still holds something that is not a number when you leave it, you get a message and the saved number comes back.
- The app also tries to save a number that is still waiting when you leave the page.

## 0.2.3

- **A word count on every chapter row.** Type the number straight onto the row; it saves when you leave the field or press Enter. Spaces and commas are fine ("4 210" or "4,210"). Something that is not a whole number is refused with a message, and the old value comes back. Empty clears it.
- The total of all chapters is shown above the list. The Words tab can still use that total as a new manuscript count.
- Fixed a missing space in the summary line ("4 chapters · 10,025 words").
- Checked by eye at 1280 px and on an iPhone-sized screen in Forest Library only.

## 0.2.2

- **Stage colours.** Each chapter stage has its own colour, shown as a stripe and a tinted dropdown on every chapter row, so you can see the stage of each chapter in book order. Colours are chosen separately for dark and light atmospheres so they stay clearly visible.
- **Progress circles.** A small circle fills up with the stage (empty for an idea, a quarter when drafting, half when drafted, three-quarters when revising, full when done), so the stage never depends on colour alone.
- **Book strip.** A thin strip above the list shows one block per chapter, in order, coloured by stage, so the whole book's progress is visible at a glance.
- **Stage filters replace the board.** The stage names above the list are filters with counts (for example "Drafted 20"). Chapters always stay in book order. While filtered, reordering is paused, with a note saying why. The "By stage" board is gone, because it does not scale to a long book.
- The chapter window's "Done" button is now "Close", so it is not confused with the Done stage.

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
