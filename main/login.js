/**
 * login.js — "Open when the computer starts".
 * The system is asked every time and nothing is saved here. People also turn this off in Windows
 * or macOS itself, and then VitalPulse must not turn itself on again.
 */

const { app } = require('electron');

const MAC = process.platform === 'darwin';

// The portable version and the Linux version are one file that unpacks itself for each start.
const FILE = (app.isPackaged && (process.env.PORTABLE_EXECUTABLE_FILE || process.env.APPIMAGE)) || process.execPath;
const ENTRY = { path: FILE, args: ['--hidden'] };

const isPossible = () => app.isPackaged && process.platform !== 'linux';

function isOn() {
    if (!isPossible()) return false;
    const { openAtLogin, executableWillLaunchAtLogin = true } = app.getLoginItemSettings(ENTRY);
    return openAtLogin && executableWillLaunchAtLogin;
}

function set(on) {
    if (!isPossible()) return;
    app.setLoginItemSettings({ ...ENTRY, openAtLogin: on });
    if (on && !isOn()) throw new Error(`${MAC ? 'Your Mac' : 'Windows'} did not let VitalPulse open by itself.${MAC ? ' Add it in System Settings → General → Login Items.' : ''}`);
}

/** Did the system open the app, and not a person? A Mac cannot pass "--hidden", but it knows the answer. */
const openedAtLogin = () => process.argv.includes('--hidden') || (MAC && app.getLoginItemSettings().wasOpenedAtLogin);

module.exports = { FILE, isPossible, isOn, set, openedAtLogin };
