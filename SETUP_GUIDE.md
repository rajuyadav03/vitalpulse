# Setup guide

## Install

| Your computer | Download | Then |
|---|---|---|
| Windows 10 or 11 | [VitalPulse-Setup.exe](https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Setup.exe) | Open it. It installs in some seconds and starts by itself. No administrator password is needed. |
| Windows, without installing | [VitalPulse-Portable.exe](https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Portable.exe) | Open it. The start takes a little longer. |
| Mac with Apple chip | [VitalPulse-Mac-arm64.dmg](https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Mac-arm64.dmg) | Drag VitalPulse to Applications, then open it. |
| Mac with Intel chip | [VitalPulse-Mac-x64.dmg](https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Mac-x64.dmg) | The same. |
| Linux | [VitalPulse-Linux.AppImage](https://github.com/rajuyadav03/vitalpulse/releases/latest/download/VitalPulse-Linux.AppImage) | `chmod +x VitalPulse-Linux.AppImage`, then open it. |

A Mac needs macOS 13 or newer.

### "Windows protected your PC"

This blue window appears because VitalPulse has no paid certificate. Choose **More info**, then **Run anyway**.

### A Mac does not want to open it

It is the same reason. Open **System Settings → Privacy & Security**, scroll down and choose **Open Anyway**. If macOS says that the app is damaged, run this in Terminal and open it again:

```bash
xattr -cr /Applications/VitalPulse.app
```

### Nothing happens on Linux

Start it in a terminal to see the reason: `./VitalPulse-Linux.AppImage`. If it says something about FUSE, `./VitalPulse-Linux.AppImage --appimage-extract-and-run` works without it.

## First start

1. Choose what bothers you. You can choose nothing and still get a good start.
2. Press **Start**.

That is all. You can change everything later in Settings.

The X button only hides the window. VitalPulse keeps running near the clock. Right-click its icon to take a break, add water, start focus, pause or quit.

## During calls

On Windows, breaks wait while an app uses your microphone or camera, and while something fills the whole screen. If one of your apps always uses the microphone, the Today page shows its name with a button **Never wait for …**. You can undo that in **Settings → Breaks**.

On a Mac or Linux, right-click the icon and pause for an hour.

## AI (optional)

1. Create a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Paste it in **Settings → AI**.
3. Use **With AI** on the Plan page, or **Write it with AI** on the Insights page.

Google retires old models from time to time. If the app says that a model is no longer available, write a newer name in **Settings → AI → Model**.

## Updates

VitalPulse asks GitHub once a day if there is a newer version and then shows an **Update** button. It opens the download page. Install the new version over the old one, your data stays. You can turn this off in **Settings → App and data**.

Only if you installed version 1 for *all users* of a Windows computer: uninstall it first. Your data stays then too.

## Where your data is

| System | Folder |
|---|---|
| Windows | `%APPDATA%\vitalpulse` |
| macOS | `~/Library/Application Support/vitalpulse` |
| Linux | `~/.config/vitalpulse` |

`vitalpulse.db` is your data. `vitalpulse-backup-v1.db` is a copy made before the upgrade from version 1. If you uninstall VitalPulse, this folder stays. Delete it if you do not need it any more. On a Mac or Linux, turn off **Open when the computer starts** before you delete the app.

## Problems

| Problem | What to do |
|---|---|
| No breaks appear | Look at the Today page. It says if breaks are paused, off, or waiting for a call or for focus to end. |
| The app does not open | It may already be running near the clock. |
| The computer is slow or the fan is loud | Turn off **Moving pictures** in **Settings → Look**. |
