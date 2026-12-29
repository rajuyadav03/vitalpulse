# VitalPulse

**A quiet desktop helper for people who work at a computer all day.** It tells you when to rest your eyes, move and drink water, based on how long you have really been at the screen. Free, private, and it works offline.

![Your day drawn as a heartbeat](docs/today.png)

## What it does

- **Breaks at the right time.** VitalPulse counts only the minutes when you use the keyboard or mouse. If you step away, that already was a break, so the timer starts again. A small card asks first: start, wait 5 minutes, or skip.
- **Guided stretches.** Movement breaks show three easy stretches with a moving figure. Eye breaks help you look away for 20 seconds.
- **Your day as a heartbeat.** Tall beats are screen time, a flat line is time away, dots are breaks, and purple is focused work.
- **Focus timer.** Pick a task and a length. Breaks and water reminders wait until you finish, and every session is saved.
- **Habits and goals.** Water, movement, workouts and sleep in one click. Unfinished goals move to the next day.
- **Weekly insights.** Simple charts, a 12-week history and a short review with one thing to try next. It is made on your computer.
- **A daily plan** from your wake and sleep times, plus your own reminders.
- **Optional AI.** Add your own Google Gemini key and AI can write the plan and the weekly review. Everything else works without it.

| Weekly insights | A movement break |
|---|---|
| ![Weekly insights](docs/insights.png) | ![A guided stretch](docs/break.png) |

*The pictures use sample data.*

## Privacy

- Your data is one SQLite file on your computer. There is no account, no tracking and no server.
- VitalPulse asks the system only one thing: how many seconds ago the keyboard or mouse was used. It never sees what you type or which app is open.
- The internet is used only when **you** press an AI button. Your name, goals and reminders are never sent. The app shows what is sent.
- Your Gemini key is encrypted by your operating system and is not part of any export.

VitalPulse helps with habits. It is not a medical device and gives no medical advice.

## Install

Download the newest version from [Releases](https://github.com/rajuyadav03/vitalpulse/releases). See the [setup guide](SETUP_GUIDE.md) for each system. Version 1 data is upgraded by itself, and a copy is kept beside it.

## Run it from the code

You need Node.js 20 or newer.

```bash
git clone https://github.com/rajuyadav03/vitalpulse.git
cd vitalpulse
npm install
npm install --prefix renderer
npm run rebuild     # builds the database module for Electron
npm start
```

| Command | What it does |
|---|---|
| `npm start` | Runs the app with live reload |
| `npm test` | Runs the tests |
| `npm run build` | Makes the installer in `dist/` |

To try things without touching your own data, set `VITALPULSE_DATA_DIR` to another folder before `npm start`.

## How it is built

Electron, React, Vite and SQLite (`better-sqlite3`). The rules are plain JavaScript without Electron, so they can be tested alone.

```
main/                 Electron: windows, tray and the bridge to the pages
  core.js             one clock per second drives breaks, focus and reminders
  ipc.js              everything a page may ask for, with every value checked
services/             the rules, no Electron inside
  breakEngine.js      when a break is due, from real screen time
  focusTimer.js       focus sessions
  scheduler.js        reminders at a time of day
  healthScore.js      the 0 to 100 score
  insights.js         week totals, the written review and the streak
  plan.js             the daily plan, and reading version 1 plans
  aiService.js        the optional Gemini calls
  dbService.js        the database and its upgrades
renderer/src/         the pages (React)
test/                 tests for the rules, the database and the AI answers
```

Choices worth knowing:

- **One tick each second instead of many timers.** Long timers drift and go wrong after sleep. Comparing the clock on every tick does not.
- **AI answers are not trusted.** They use a JSON schema, are checked again in code, and a failed call shows the reason and keeps your old plan.
- **Pages are locked down.** They run in a sandbox, can load only the app's own files, and can call only the functions in `preload.js`.

## Good to know

- Watching a video without touching the mouse counts as time away.
- Breaks appear on the screen where your mouse is. On a call or sharing your screen? Right-click the tray icon and pause for an hour.

## License

MIT
