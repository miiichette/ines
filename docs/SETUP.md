# Setting up Inès (version 0.1)

You do not need to write code. You will create three free accounts, copy a few values between them, and press some buttons.
Allow about an hour. Each stage works on its own, so you can stop after any of them.

> **I could not run these steps on your accounts.** I wrote them from the services' documentation and from how the app is built.
> Menu names in Supabase, Google Cloud and GitHub change from time to time, so a label may differ slightly from what I wrote.
> If a step does not match what you see on screen, stop and tell me what you see instead of guessing.

## What works at each stage

| After stage | What you have |
|---|---|
| 1. Publish the app | The app opens at a web address and installs on your devices. Your data stays **on that one device only** (the badge says "This device only"). Each device has its own separate copy. |
| 2. Database | Your data is stored in your private database. Not yet linked to the app. |
| 3. Google sign-in | You sign in with Google. Only your account can ever enter. |
| 4. Connect | The app syncs between your Mac, Windows PC and iPhone. |
| 5. Google Calendar (optional) | The Planner shows the Google calendars you choose and keeps them in step with Inès while the app is open. |

## Stage 1: Publish the app (GitHub Pages)

1. Open your repository: `https://github.com/miiichette/ines`.
2. Go to **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Go to the **Actions** tab. A run called "Build and publish" may already show a red cross: it ran before Pages was switched on. That is expected. Open the latest run and press **Re-run all jobs**, or choose "Build and publish" on the left and press **Run workflow**. It takes a few minutes.
4. When it shows a green tick, your app is at **https://miiichette.github.io/ines/**.

If the run shows a red cross, open it and send me the error text. Nothing is published unless the tests pass.

**Install it like an app**
- **iPhone:** open the address in **Safari**, tap Share, then **Add to Home Screen**. (Notifications arrive in a later version and only work from the Home Screen icon.)
- **Mac / Windows:** open it in Chrome or Edge and use the install icon in the address bar. Safari on Mac: File → Add to Dock (I have not tested this).

## Stage 2: Create your database (Supabase)

1. Create a free account at supabase.com and choose **New project**. Pick a region in Europe and write down the database password somewhere safe (a password manager is best).
2. When the project is ready, open **SQL Editor → New query**.
3. On GitHub, open `supabase/migrations/0001_init.sql`, press **Raw**, copy everything, paste it into the SQL Editor and press **Run**. It is safe to run twice.
   Then do the same with `supabase/migrations/0002_grants.sql` (a **New query**, paste, **Run**). This second file gives your signed-in account permission to use the table. Without it the app shows "permission denied for table records".
4. This file also makes the database **single-owner**: the first Google account that signs in becomes the owner, and every later sign-up is refused by the database itself.

> **Sign in yourself first, before sharing the address with anyone.** Whoever signs in first owns the app.

**Two things to know about the free plan** (checked on Supabase's pricing page when I wrote the plan):
- The free database **pauses after about a week without use** and you have to press "Restore" in the Supabase dashboard. Using the app most weeks avoids it.
- Free projects have **no automatic backups**. Download a backup file regularly (Settings → Data and backup → Download a backup), and keep it somewhere private. Nightly automatic backups to your Drive are planned for a later version.

## Stage 3: Let Google sign you in

You need to create a Google "OAuth client" so that "Sign in with Google" works.

1. Go to console.cloud.google.com and create a project (any name).
2. Open **Google Auth Platform** (older name: **APIs & Services → OAuth consent screen**). Choose **External**, fill in an app name and your email, and save.
3. **Add yourself as a test user** (Audience → Test users) and **leave the app in "Testing"**. Publishing needs a website that Google has verified, which a `github.io` address may not satisfy. Sign-in itself only asks for your name and email, which Google does not expire after 7 days. (Calendar access in stage 5 is different: see there.)
4. Open **Credentials → Create credentials → OAuth client ID → Web application**.
5. Under **Authorized redirect URIs** add: `https://<your-project-ref>.supabase.co/auth/v1/callback`
   (Supabase shows the exact address under **Authentication → Providers → Google**. Copy it from there.)
6. Copy the **Client ID** and **Client secret**.
7. In Supabase, open **Authentication → Providers → Google**, turn it on, paste the Client ID and secret, and save.
8. In Supabase, open **Authentication → URL Configuration**. Set **Site URL** to `https://miiichette.github.io/ines/` and add the same address under **Redirect URLs**.

The Client secret goes only into Supabase. **Never put it in GitHub.**

## Stage 4: Connect the app to your database

1. In Supabase, open **Project Settings → API**. Copy the **Project URL** and the **anon / public key**.
   The anon key is meant to be public. It cannot read anything without your sign-in, because the database checks that every record belongs to you. **Do not copy the `service_role` key anywhere.**
2. On GitHub, open `public/config.json`, press the pencil icon, and fill it in like this:
   ```json
   {
     "supabaseUrl": "https://YOUR-PROJECT-REF.supabase.co",
     "supabaseAnonKey": "YOUR-ANON-KEY"
   }
   ```
3. Press **Commit changes**. The app republishes in a few minutes.
4. Open the app. You should see a sign-in screen. Sign in with Google, **with the account you want to own the app**.
5. The badge at the top right should say **Saved**. Make a task on one device and check that it appears on another.

If the badge shows an error, click it. It says what failed in plain words.

## Stage 5: Google Calendar (optional, about 15 minutes)

> I could not open Google's documentation pages while writing this, so the menu names below come from memory and search results. If a label differs from what you see, stop and tell me what you see.

**What you are agreeing to.** Inès asks Google for two permissions: to list your calendars, and to view and edit events on your calendars. It cannot read your email or files. It only syncs the calendars you tick in the Planner. Events you sync are copied into your own private database, so they appear on all your devices; guests' email addresses are not copied (only how many guests there are).

**The catches.**
- Google shows an "unverified app" screen. Press **Advanced**, then **Continue**.
- While your Google project is in "Testing", Google ends this permission after **7 days**. You tap **Reconnect Google** about once a week.
- Google's passes last about an hour. After that, the Planner shows **Reconnect Google**. Changes you make meanwhile are kept and sent afterwards.
- Syncing only happens while Inès is open. Google's own reminders still reach your iPhone when it is closed.

**Steps.**
1. In console.cloud.google.com, with your `ines` project selected, search for **Google Calendar API** and press **Enable**.
2. Open **Google Auth Platform → Data Access** (older name: OAuth consent screen → Scopes), press **Add or remove scopes**, and add these two (paste each into the filter box):
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly`

   Save. Google may label them "sensitive". Tell me what label you see.
3. Open **Clients → Create client → Web application**. Name it `ines-calendar` (a separate key from the one Supabase uses, so the working sign-in is not touched). Under **Authorized JavaScript origins** add `https://miiichette.github.io` (no slash and no path at the end). Leave redirect URIs empty. Press **Create**.
4. Copy the **Client ID** only. It ends in `.apps.googleusercontent.com` and is public by design. Ignore the client secret: this key does not use it, and it must never go into GitHub.
5. On GitHub, edit `public/config.json` and add the line, keeping the commas right:
   ```json
   {
     "supabaseUrl": "https://YOUR-PROJECT-REF.supabase.co",
     "supabaseAnonKey": "YOUR-ANON-KEY",
     "googleClientId": "YOUR-CLIENT-ID.apps.googleusercontent.com"
   }
   ```
6. Wait for the green tick in **Actions**, reload the app, open **Settings → Google Calendar**, and press **Connect Google Calendar**. Tick the calendars you want to sync. Calendars you can edit are listed first; holidays, birthdays and calendars shared with you are under "Read-only calendars".

**Turning it off.** In **Settings → Google Calendar**, **Disconnect** stops syncing on that device. Nothing is deleted in Inès or in Google. To remove the permission everywhere, remove Inès from the third-party access list in your Google Account's security settings.

## Your data: back up, restore, recover

- **Back up:** Settings → Data and backup → **Download a backup**. This downloads one file with everything, including the recycle bin. It is **not encrypted**: treat it like a private diary.
- **Restore:** Settings → Data and backup → **Choose a backup file**. The app checks the file first and tells you exactly how many records it would add or update. A broken file is refused without changing anything. Restoring only adds or updates: it never deletes what you have now.
- **Deleted something?** Deleted items go to the recycle bin (Settings → Data and backup) and **Undo** appears right after the action.
- **Appearance reset** never touches your data.
- **Signing out** removes the copy on that device. It warns you first if something has not synced yet.

## Updating and rolling back

- **Update:** I push a new version to GitHub and the app republishes by itself. Your devices ask before switching to the new version, so an update never reloads a page while you are writing.
- **Roll back:** on GitHub, open **Actions**, pick the last green run before the problem, and press **Re-run all jobs**. Your data is in Supabase and is not touched by app updates. **Download a backup before any update that changes how data is stored** (I will tell you when one does). The app upgrades old data in place and does not make an automatic backup first; migrations are tested only on synthetic old data (see the test report).

## What is not built yet

The rooms (Writing, Study, Celestial, My People, Library, Kitchen, Dressing, Garden) are shown on Today as designed doors. Each one says what is planned. Only Today, Inbox, search, appearance and your data tools work in this version. See `docs/ROADMAP.md`.
