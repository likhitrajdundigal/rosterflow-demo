# RosterFlow

A black-and-yellow roster and daily task demo for **Keperra, The Gap, Thornhills and Middlepark**.

**[Open the demo](https://likhitrajdundigal.github.io/rosterflow-demo/)**

## Try it as a manager

1. Choose **Manager** and select **Continue to demo**. No password is needed.
2. On the dashboard, select **Explore last month’s sample data**, then choose a store.
3. Review staff profiles, completion scores and clickable weekly hours. Select dates in the hours popup to total recorded worked hours.
4. Open **Roster**, choose a store beside Publish, then click a date to assign people. Try a full day, split shift or copy-previous-day preset.
5. Expand **Team / who’s off** on a date to see availability and assignments across stores.
6. Open **Daily tasks** to review assignments, pass tasks to staff or create an optional job such as “Buy drinks”.

To try the teammate view, select a teammate in the **Demo account** dropdown (inside **Account** on a phone). Their checklist includes their own tasks and assigned optional jobs. Select a date with a saved shift to see its checklist. Photo completion is available for today's open-store tasks.

## What the demo includes

| Area | Features |
| --- | --- |
| Stores | Four store contexts, weekday and weekend hours |
| Rosters | Monthly/weekly calendar, manager shifts, availability checks, duplicate staffing alerts |
| Staff | Unavailable date/time blocks, shift list, attendance clock-in/out |
| Daily tasks | Six required tasks, balanced assignments and suggested finish times |
| Extra work | Optional bins/cardboard/cupboard jobs and manager-created errands |
| Evidence | Photo upload, task completion, review/redo and task handovers |
| Overview | Staff profiles, daily history, selectable worked hours and completion scores |
| Rewards | Required score out of 100, +5 per optional completion, gold glow above 100 |
| Installation | iPhone/Android home-screen app support and offline app shell |

## Phone experience

- Bottom tabs for Home, Time off, Roster, Team (manager) and Tasks.
- Compact header with an Account menu for profile switching, sign-out and installation help.
- A month picker shows one selected day's shifts, with a Today shortcut.
- Staff overview cards fit the screen without sideways table scrolling.
- Full-screen shift and task dialogs keep close/save controls easy to reach.
- Task filters show All, To do or Done, with a Today button next to the date.

## Demo limitations

- **Sample data only.** Historical shifts, clock records and task results are generated examples.
- **Demo login, not secure authentication.** Anyone opening the demo can choose a sample role.
- **Data stays in each browser.** Rosters and task records use localStorage; photos use IndexedDB. Your manager's browser will have its own independent sample data.
- Photos and roster changes are not synced across devices. Clearing browser storage resets that browser's demo.
- Scheduled task instances are prepared when the app opens or future roster days are saved. Push notifications and unattended shared automation are pending the backend.
- Android APK packaging and device release checks are pending. The current release is a web/PWA demo.

## Run locally

No dependencies need to be installed.

```sh
npm start
```

Open `http://127.0.0.1:5173/`.

```sh
npm run check
npm run build
```

The build copies only the public app files and icons into `dist/`. It does not include documentation, credentials, uploaded photos or local browser records.

## Project layout

```text
index.html                 App shell, demo login and dialogs
app.js                     Stores, roster calendar and unavailable time
features.js                Tasks, staff profiles, scoring and hours
styles.css                 Responsive black-and-yellow theme
mobile.js                  Phone calendar, navigation and account menu
pwa.js                     Home-screen installation helpers
sw.js                      Offline app-shell cache
manifest.webmanifest       Web app metadata and install icons
icons/                     App icons
scripts/build.mjs          Static publishing build
.github/workflows/deploy.yml  Automatic GitHub Pages deployment
docs/product-brief.md     Requirements and implementation history
```

## Publish updates

Push changes to `main`. The **Publish demo** workflow checks JavaScript, builds `dist/` and deploys it to GitHub Pages. The demo uses relative asset paths so it works under `/rosterflow-demo/`.

This repository contains the demo source. It is not the final shared production system.
