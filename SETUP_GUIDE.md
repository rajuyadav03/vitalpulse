# Setup guide

## Install

Get the newest file from [Releases](https://github.com/rajuyadav03/vitalpulse/releases).

| System | File | Then |
|---|---|---|
| Windows | `VitalPulse-…-Setup.exe`, or `…-Portable.exe` to run without installing | If Windows shows a blue warning, choose **More info**, then **Run anyway**. The app is not signed with a paid certificate. |
| macOS | `.dmg` | Drag it to Applications. If macOS says it is damaged, run `xattr -cr /Applications/VitalPulse.app` in Terminal. |
| Linux | `.AppImage` | `chmod +x VitalPulse-*.AppImage`, then open it. |

## First start

1. Write your name, wake and sleep times, and the kind of work you do.
2. Choose how often you want breaks. You can change this at any time in Settings.

The X button hides the window. VitalPulse keeps running near the clock. Right-click its icon to add water, start focus, pause or quit.

## AI (optional)

1. Create a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Paste it in **Settings → AI**.
3. Use **With AI** on the Plan page, or **Write it with AI** on the Insights page.

Google retires old models from time to time. If the app says a model is no longer available, write a newer name in **Settings → AI → Model**.

## Where your data is

| System | Folder |
|---|---|
| Windows | `%APPDATA%\vitalpulse` |
| macOS | `~/Library/Application Support/vitalpulse` |
| Linux | `~/.config/vitalpulse` |

`vitalpulse.db` is your data. `vitalpulse-backup-v1.db` is a copy made before the upgrade from version 1.

## Problems

| Problem | What to do |
|---|---|
| No breaks appear | Look at the Today page. It says if breaks are paused, off, or waiting for focus to end. |
| The app does not open | It may already be running near the clock. |
| `npm start` shows a module version error | Run `npm run rebuild`. |
| `npm run build` on Windows says "Cannot create symbolic link" | Turn on Developer Mode in Windows settings, or run the terminal as administrator. |
