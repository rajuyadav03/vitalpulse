<p align="center"><img src="assets/icon.png" width="112" alt="VitalPulse"></p>
<h1 align="center">VitalPulse</h1>
<p align="center"><b>Feel better at your desk.</b><br>VitalPulse tells you when to rest your eyes, stretch and drink water, and a moving person shows you how.<br>Free, private, and it works offline.</p>

<p align="center">
  <a href="https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Setup.exe"><b>⬇ Download for Windows</b></a>
  &nbsp;·&nbsp; <a href="https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Mac-arm64.dmg">Mac (Apple chip)</a>
  &nbsp;·&nbsp; <a href="https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Mac-x64.dmg">Mac (Intel)</a>
  &nbsp;·&nbsp; <a href="https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Linux.AppImage">Linux</a>
</p>

<p align="center"><img src="docs/vitalpulse.webp" width="880" alt="The Today page, two guided stretches and a breathing break, all moving"></p>

## Why most people turn break apps off

| The problem | What VitalPulse does |
|---|---|
| A reminder pops up in the middle of a call | It waits until your call, film, game or slide show is over, and then asks. *(Windows)* |
| The timer rings when you have just come back from lunch | It counts only the time when you really use the computer. A walk already was a break. |
| "Stretch now!" But how? | You say what hurts. A moving person shows the right stretch, and the muscle that you should feel glows. |
| Dry, tired eyes | 20 seconds of looking far away, and a tiny hint to blink. |
| Big pop-ups that you close without reading | A small card asks first: start now, in 5 minutes, or skip. |
| You do not know what really helps you | One question in the evening. After some days you see what your good days have in common. |
| Health apps that collect your data | There is no account. Everything is in one file on your computer. |

<p align="center"><img src="docs/card.webp" width="392" alt="The small card: Time to move. Skip, In 5 min, Start now"></p>

## Ready in one minute

1. **Download** the file for your computer and open it. Windows may show a blue warning, because the app has no paid certificate: choose **More info**, then **Run anyway**. The [setup guide](SETUP_GUIDE.md) has the steps for Mac and Linux.
2. **Choose what bothers you**, for example a stiff neck or tired eyes.
3. Press **Start**. VitalPulse makes the settings for you and stays near the clock.

| One question, then it is ready | A focus timer that keeps breaks away |
|---|---|
| ![The setup: choose what bothers you](docs/setup.webp) | ![45 minutes of focus on one task](docs/focus.webp) |

| Your week in plain words |
|---|
| ![The weekly review with one thing to try next](docs/insights.webp) |

*The pictures use sample data.*

## What is inside

- **Breaks:** eye breaks, 15 stretches for neck, shoulders, back, wrists and energy, and slow breathing. Full screen or as a small card.
- **Tiny hints** to blink and to sit tall. They disappear by themselves and never take the keyboard away from you.
- **Focus timer** with rain, ocean, wind or a soft hum, and a small clock that stays on top of your work. Breaks wait until you finish.
- **Your day as a heartbeat:** tall beats are screen time, a flat line is time away, dots are breaks.
- **Water, movement, workouts and sleep** in one click. Goals for today, your own reminders, and a simple daily plan.
- **Insights:** a short review of every week, a 12-week history, and a picture of your week to share.
- **A living mountain lake** that follows the time of day, with northern lights at night. Prefer it calm? Turn off **Moving pictures**.
- **Light on your computer.** Near the clock, without a window, VitalPulse needs less than 150 MB of memory and less than 1% of one processor core.
- **Optional AI.** With your own Google Gemini key, AI can write the plan and the weekly review. Everything else works without it.

## Privacy

- Your data is one SQLite file on your computer. There is no account, no tracking and no server.
- VitalPulse asks the system how many seconds ago the keyboard or mouse was used. It never sees what you type.
- To wait for calls, it looks at the **name** of the app that uses the microphone or camera. It never listens or watches, and you can turn this off.
- Once a day it asks GitHub if there is a newer version. Nothing about you is sent, and you can turn this off too.
- AI is used only when **you** press an AI button. Your name, goals and reminders are never sent, and the app shows what is. Your key is encrypted by your operating system.

VitalPulse helps with habits. It is not a medical device and gives no medical advice.

## Good to know

- VitalPulse can see calls and full-screen apps only on Windows. On a Mac or Linux, right-click its icon and pause for an hour.
- A video in a normal window, without touching the mouse, counts as time away.
- Data from version 1 is upgraded by itself, and a copy is kept beside it.

## Run it from the code

You need Node.js 22 or newer.

```bash
git clone https://github.com/rajuyadav03/vitalpulse.git
cd vitalpulse
npm install
npm install --prefix renderer
npm start
```

| Command | What it does |
|---|---|
| `npm start` | Runs the app with live reload |
| `npm test` | Runs the tests |
| `npm run build` | Makes the installer in `dist/` |
| `npm run try` | Opens the finished app from `dist/` like a new user and checks that it works |

To try things without touching your own data, set `VITALPULSE_DATA_DIR` to another folder before `npm start`.

## How it is built

Electron, React, Vite, SQLite (`better-sqlite3`) and WebGL. The rules are plain JavaScript without Electron, so they can be tested alone.

```
main/                 Electron: windows, icon near the clock, and the bridge to the pages
  core.js             one clock per second drives breaks, focus and reminders
  busy.js             is this a bad moment? (calls and full screen, Windows)
  ipc.js              everything a page may ask for, with every value checked
services/             the rules, no Electron inside
  breakEngine.js      when a break is due, from real screen time
  moves.js            the stretches, and which ones to show for what hurts
  quickSetup.js       turns the answers of the setup into settings
  insights.js         week totals, the written review and what helps you
  dbService.js        the database and its upgrades
renderer/src/         the pages (React)
  scene/              the living lake: painted mountains, live sky and water
  figure/             the person: skeleton, poses and a WebGL body
tools/                the pictures, and the check before a release
test/                 tests for the rules, the database and the AI answers
```

Choices worth knowing:

- **One tick each second instead of many timers.** Long timers drift and go wrong after sleep. Comparing the clock on every tick does not.
- **The pictures are made by code.** The mountains, the person and all sounds are drawn or calculated, so there are no stock files. See [tools/pictures](tools/pictures/README.md).
- **All moving pictures share one clock** and draw 30 times a second, less when you work in another window, and not at all when the window is hidden.
- **AI answers are not trusted.** They use a JSON schema, are checked again in code, and a failed call shows the reason and keeps your old plan.
- **Pages are locked down.** They run in a sandbox, can load only the app's own files, and can call only the functions in `preload.js`.
- **No release without a real start.** GitHub installs and opens the downloads on Windows, Mac and Linux like a new user. On Windows it also updates the last release and uninstalls. If something does not work, nothing is published.

## License

MIT
