# Four-store roster and task app

## Product goal

A shared system for the Keperra, The Gap, Thornhills and Middlepark shops. Managers plan and publish rosters, assign daily work, and review completion evidence. Teammates record unavailable times, see their own shifts and assigned work, complete tasks with photos, and request task swaps.

## People and access

- **Owner / manager:** access all four stores; manage staff, store hours, rosters, standard and optional tasks, assignment, publication, edits, completion records and performance views.
- **Store manager (optional role):** manage assigned store(s), with access limited to those stores.
- **Teammate:** access their own shifts, availability, tasks, task swap requests and profile. They can see task assignments for their active shift.

The web admin and iOS/Android app use the same account and live data. A teammate can be assigned to one or more stores.

## Store setup

| Day | Standard opening hours |
| --- | --- |
| Monday–Friday | 7:00 am–7:00 pm |
| Saturday | 7:00 am–6:00 pm |
| Sunday | 9:00 am–6:00 pm |

Managers can override hours for public holidays and special dates. Each store has its own roster, daily task board, completion history and team assignment.

## Roster workflow

1. Teammates enter availability by selecting unavailable blocks (for university, appointments or personal commitments), with an optional note.
2. The manager selects a store and month. The calendar shows the store's usual hours for each date.
3. For each day, the manager creates one or more shifts, assigns teammates, and adjusts start/end times. Common patterns include 7 am–7 pm, 7 am–1 pm and 1 pm–7 pm; holiday hours can be changed per date.
4. The manager checks coverage and availability conflicts, saves a draft, then publishes the month.
5. Publishing sends a roster notification to all affected teammates. Editing a published roster sends an update only to teammates whose shifts changed.
6. Teammates receive a reminder about the next day's shift at the end of each day. Notification time should be configurable by store and use the store's local timezone.

The manager can publish a roster once a month and still make later edits. The system should preserve a change history so the manager can see who changed a published shift and when.

## Daily work workflow

Each store starts with these required daily tasks:

- Clean shelves
- Clean floor
- Refill drinks fridge
- Refill gift card stand
- Refill glasses stand
- Refill toys stand

Managers can add optional tasks (for example, fill display drawers), choose whether they are required, and assign each item to one teammate. When a shift is published or changed, the manager assigns tasks across the teammates working that day; assignment should be balanced but remain editable by the manager.

On shift, a teammate sees their shift time and a task list with task name, due/status, and assignee. Pending work is highlighted red. To finish, they mark the task done and upload a photo as evidence. Optional tasks use the same completion flow. A teammate may request to pass a task to another teammate; the recipient can accept or decline, and the task remains with its current owner until accepted. Managers can review the photo, completion time and any transfer history.

At store close, any unfinished task is recorded as incomplete for that date. Records are retained rather than reset so previous days can be reviewed.

## Manager views

- Store selector, with a separate page/context for each store.
- Monthly roster calendar and day editor, showing shift coverage, availability conflicts and holiday hours.
- Daily task calendar/history. Each date shows completed/total; green for all complete, yellow for partially complete, red for low completion. Clicking a date opens the tasks, assignees, evidence photos and incomplete items.
- Team profiles with completed/incomplete task history and a transparent score. A suggested initial score is completion rate over the most recent 30 days, with incomplete tasks reducing the score and approved task transfers attributed to the final assignee. Managers should be able to inspect the underlying records; the score should not hide context such as leave or approved swaps.
- Roster publication and change notices.

## Product rules to confirm during implementation

- Whether staff can work at multiple stores and whether there is a store manager role.
- The desired monthly roster period start/end and end-of-day reminder time.
- Whether a photo is required for every standard task or only selected tasks.
- What completion threshold counts as “low” for red versus yellow calendar days. Initial suggestion: green 100%, yellow 60–99%, red below 60%.
- Whether task-score weighting should be flat or managers can set weights. Initial suggestion: equal weight per task and a rolling 30-day completion percentage.
- The business's public holiday dates and any per-store exceptions.

## Recommended implementation

Use a cross-platform Expo / React Native app for iOS and Android, plus a responsive web admin using the same TypeScript codebase where practical. Use Supabase for authentication, PostgreSQL data, photo storage and role/store access rules. Use push notifications through APNs/FCM (via Expo during the first release), with scheduled server-side jobs for next-day reminders. Keep store/timezone, task and roster history in the database; local storage is only suitable for a demo, not the live product.

Suggested delivery order:

1. Shared database, accounts, role/store access and store setup.
2. Monthly roster, availability blocks, drafts, publishing and change notifications.
3. Daily assigned tasks, photo evidence and swap requests.
4. Manager history calendar, team profiles, scoring and operational polish.
5. Test on iOS and Android, then publish to the app stores.

## Early operating-cost estimate

For four shops and a small team (roughly 10–30 people), low/moderate photo use and one production environment. These are service costs only; they exclude app design/build, maintenance, GST, staff devices and payment/transaction costs.

| Item | Planning estimate |
| --- | ---: |
| Supabase production project (database, auth and included storage/bandwidth) | US$25/month baseline, plus usage if included limits are exceeded |
| Web hosting | US$0–20/month for a small deployment; use a commercial plan if required by the host's terms/features |
| Domain | About A$20–40/year |
| Push notifications | Usually no per-notification charge through APNs/FCM; Expo build/update plan may be free at low usage or paid for higher build volume |
| Email delivery (optional) | Free/low tier initially; budget roughly US$0–15/month if a paid transactional email service is needed |
| SMS (optional) | Usage based; avoid for routine reminders initially |
| **Likely app service total** | **About US$25–60/month (roughly A$40–95/month), plus domain** |
| Apple Developer Program | US$99/year (roughly A$150/year) |
| Google Play Console | US$25 one time (roughly A$40) |

This estimate assumes the database's included storage is enough. Photo retention and full-resolution uploads are the main likely drivers of extra storage/backup cost. Cost should be rechecked against actual usage before launch. A demo can run for close to $0/month, but it will not provide shared secure accounts or reliable notifications.


## Agreed development and distribution approach

Start on free services during development. Do not purchase plans or deploy the final service yet. Distribute Android via a signed APK directly to the team, with a documented update process. Start iPhone distribution as an HTTPS PWA installed from Safari using Add to Home Screen. A PWA also works on Android and desktop.

### Foundation implemented

- Install manifest, PNG app icons and Apple home-screen metadata.
- Home-screen installation instructions and a native browser install prompt when available.
- Service worker caches only the app shell for offline loading after the first successful visit.
- Four store contexts with isolated roster data and publication state.
- Month/week roster views and weekday/weekend opening-hour defaults when choosing a shift date.
- Shift time validation and overlapping-shift checks across stores.
- Explicit demo profile labeling; this is browser-local sample data, not secure authentication.

### Next implementation stages

- Free shared backend, real manager/teammate login and enforced permissions.
- Unavailable time blocks, date-based roster editor and publication history.
- Clock-in, daily task assignments, required photos, transfers, calendar history and transparent scores.
- Server-scheduled push notifications for published/changed rosters and next-day reminders.
- Signed Android APK packaging and device installation checks for iPhone/Android.

### Run the development preview

From the project folder, run `python3 -m http.server 5173 --bind 127.0.0.1` and open `http://127.0.0.1:5173`. There is no dependency installation or build step for this foundation. Localhost supports service workers for development; installing on an actual phone requires serving the app at an HTTPS URL reachable from that phone. Device installation, push, and offline behavior still require device testing before release.

Reference for iPhone web push support: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/


## Calendar and unavailability update

Teammates are available by default. The Unavailability screen records either an entire day or a time block, applying across stores. Existing positive availability data is not reinterpreted as unavailable time. Existing saved shifts are preserved.

The manager selects a store or All stores and uses the monthly/weekly calendar. Each shift shows its store, teammate, start/end and draft/published state. Selecting a date opens a dialog for that date with a store picker, one or more shift assignments and the team's unavailable blocks. Standard hours prefill the day, including weekends. Managers can edit the times, split the day, remove shifts, or change store context. Saving rejects overlapping assignments across stores and unavailable-time conflicts; publication also rejects remaining unavailability conflicts. Editing a day invalidates the relevant published week/month for that store.

Theme: black and yellow with responsive calendar/list layouts and keyboard-accessible date buttons and dialog. Checked in the browser: timed unavailability creation/removal, blocked full-day assignment, valid afternoon save, cross-store overlap rejection, Sunday defaults, and desktop/mobile layouts. Temporary test entries were removed. The app remains a local sample-data preview; backend permissions and actual notifications are pending.


## Staff overview and daily task implementation

- Renamed the manager sample account to Manager and added a demo login/sign-out screen. This is a clearly labelled profile-based local preview, not password authentication.
- Manager dashboard has four store overview cards and a store-selection overview screen. Per-store staff profiles show task outcomes, a completion score capped at 100, current-week scheduled hours and a daily completion calendar.
- Click a staff member's hours to select individual dates, then confirm a worked-hours total. Worked hours come from attendance records; future scheduled hours are not represented as worked. The date-range selector supports reviewing prior months.
- Generated November 2026 sample history (relative to the current month on first initialization): 240 shifts, sample clock records and six tasks per store per day. Sample records are labelled and generated once without replacing existing roster days.
- Saving a roster day creates six daily tasks and distributes unfinished tasks across its shifts. Completed assignments retain their ownership. The manager can take shifts and receive tasks.
- A staff task board provides photo-required completion, device-local IndexedDB photo storage, a progress indicator, optional transfer requests accepted/declined by the recipient and a manager request-redo action. Photos and checklist state are not shared across devices yet.
- Scores use finished / (finished + incomplete) × 100 for the selected period/store. Pending tasks do not count until store close. The status/score is calculated when the app opens; unattended server processing and actual push reminders remain pending.
- Added clock-in/out for a person's current rostered day. Attendance uses actual clock times; seeded previous-month attendance is explicitly synthetic.
- Duplicate staffing in the same store is warned about in the day editor and overview and requires confirmation on save/publish. A person's simultaneous assignments across stores remain blocked.
- Roster page includes a store selector beside Publish roster, weekday/weekend header colours, am/pm labels and time selectors, full-day/split-day presets and copy-previous-day.

Validation: JavaScript syntax checks; generated sample data is idempotent with no overlapping assignments for a person; score deduction and time-format checks; browser checks of demo login, store selection, November profile/history, selected-date hours (69 sample hours for Staff 1 at Keperra), manager roster assignment, six auto-created tasks, photo save/view, redo request and duplicate staffing warning. Temporary test shifts and task outcomes were removed afterward.


## Timed daily tasks and optional rewards

The required daily task list is limited to dusting shelves, cleaning the floor, and refilling drinks, gift cards, sunglasses and toys. Tasks are balanced by distinct people rostered that day, rather than by the number of shift rows. One person gets all six; two people get three each. With a normal 7 am–1 pm / 1 pm–7 pm split, the morning owner gets shelves (8:30 am), sunglasses (10 am) and gift cards (11:30 am). The afternoon owner gets drinks (2:30 pm), toys (4 pm) and floor cleaning (6:30 pm). Times adapt to actual shift hours, including Sunday opening. Finished records and accepted handovers retain their ownership; historical sample tasks use the updated schedule. Every completion requires a photo.

Three shared optional jobs appear separately: throw out bins, clear cardboard, fill/organise cupboard. A person rostered at the store can finish an unclaimed optional job with photo proof. The job is credited to that person once per store/day, adding 5 points. Undone optional jobs never create incomplete work or reduce scores. Core staff score remains the required completion percentage out of 100; optional points are added above it, with no total cap. Scores above 100 have a subtle animated gold glow, respecting reduced-motion preferences. Store completion counts/calendar percentages track required tasks only.

Each manager roster day card now expands to show the team's assignments across stores, off-roster availability, partial unavailable blocks and whole-day unavailability. Being off roster is explicitly distinguished from being unavailable or working elsewhere.

Validation: allocation and time checks for a two-person split, one full-day person and repeat shift rows for the same person; exactly six required and three optional tasks; zero penalty for unfinished optional jobs; +5 for an optional completion; 105-point gold state. Browser checks cover timed task cards, the separate optional section, expanded availability and historical sample profiles with gold scores. Local demo/account limitations still apply.


## Manager task delegation and creation

Managers can directly pass any unfinished required task to another staff member rostered at the same store on that date. The form includes a new finish time, and validates that the recipient is working and available at that time. Assignment is immediate, clears any pending handover request and records who reassigned the task. Staff-initiated requests still require recipient acceptance. Finished and closed-day records cannot be reassigned.

The manager's Daily tasks screen now has Create task, with name, description, store, am/pm finish time, assignee (or automatic selection), start date and daily / selected weekdays / specific date scheduling. Recurrence rules persist locally. Upcoming occurrences are created on app startup and when future roster days are saved, without retroactively adding tasks before the rule's start date. Dates without eligible rostered staff show an unassigned task for manager review; these do not reduce staff scores. Manager-created tasks require photo evidence and count as required work. Stopping a schedule removes uncompleted current/future occurrences while retaining completed and historical records.

Validated specific-date creation and description display, automatic assignment on roster save, immediate manager-to-teammate assignment with an adjusted time and recipient checklist visibility, plus recurrence/start-date/idempotence logic. Temporary task and roster test records were removed. Recurrences and assignments remain device-local; unattended shared automation and notifications require the planned backend.


## Assigned optional errands

New manager-created tasks now go into the selected teammate's optional section, rather than adding required work. Managers can create errands such as Buy drinks with a description, store, person, finish time and the existing daily/weekday/date scheduling options. The chosen teammate sees their assigned optional job; other staff do not see or complete it. Shared bins/cardboard/cupboard jobs remain available to the rostered team. Manager-created jobs can be reassigned from their optional cards.

Assigned optional tasks can be completed by their assignee with photo proof, adding 5 bonus points. Unfinished optional jobs never reduce core scores. Existing completed historical custom records retain their prior classification; unfinished upcoming custom occurrences follow their rule's optional setting (optional by default).

Verified the Buy drinks example in Staff 1's optional checklist, description/time display, absence from Staff 2's view, assigned-user completion eligibility, no negative score impact and +5 completion scoring. Temporary test job and roster were removed.


## Phone usability update

Compact phone header with an Account menu replaces the large always-visible profile panel. Bottom tabs give quick access to Home, Time off, Roster, Team (manager) and Tasks, with safe-area spacing and active-tab labels. The roster's compact month/week picker shows one selected day's shifts; Today returns to the current period. Staff overview tables become profile cards on small screens. Dialogs fill the phone screen, keep headers/close controls visible, and use larger form controls and sticky save actions. Task All/To do/Done filters preserve the full day's completion totals, and a Today shortcut resets the task date. Unavailable-time forms default to today's date.

Checked phone layouts at 390 px and 320 px, with no horizontal document overflow, day selection and shift dialog, staff profile access, account switching, four-tab teammate navigation and required task filter results. Phone emulation does not replace testing on physical iOS/Android devices.
