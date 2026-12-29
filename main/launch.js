/**
 * launch.js — How VitalPulse is opened: when the computer starts, and again after all data was deleted.
 *
 * What happens at login is read from the system every time, and nothing is saved here. People also
 * turn this off in Windows itself, and then VitalPulse must not turn itself on again.
 */

const { app } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { ID, loginFile, opensAtLogin } = require('../services/loginFile');

const SYSTEM = process.platform;
const WINDOWS = SYSTEM === 'win32';
const MAC = SYSTEM === 'darwin';

// The portable version and the Linux version are one file that unpacks itself for each start.
const PROGRAM = (app.isPackaged && (process.env.PORTABLE_EXECUTABLE_FILE || process.env.APPIMAGE)) || process.execPath;
const ENTRY = { path: PROGRAM, args: ['--hidden'] };
const LOGIN_FILE = MAC
    ? path.join(app.getPath('home'), 'Library', 'LaunchAgents', `${ID}.plist`)
    : path.join(app.getPath('appData'), 'autostart', 'vitalpulse.desktop');

function isAtLogin() {
    if (!app.isPackaged) return false;
    if (WINDOWS) {
        const { openAtLogin, executableWillLaunchAtLogin } = app.getLoginItemSettings(ENTRY);
        return openAtLogin && executableWillLaunchAtLogin;
    }
    try { return opensAtLogin(SYSTEM, fs.readFileSync(LOGIN_FILE, 'utf8'), PROGRAM); } catch { return false; }
}

function setAtLogin(on) {
    if (!app.isPackaged) return;
    if (WINDOWS) {
        app.setLoginItemSettings({ ...ENTRY, openAtLogin: on });
        if (on && !isAtLogin()) throw new Error('Windows did not let VitalPulse open by itself.');
    } else if (on) {
        // Opened from the disk image or from Downloads, the program is in a place that is gone after a restart.
        if (MAC && /^\/(Volumes|private\/var)\//.test(PROGRAM)) throw new Error('Drag VitalPulse to Applications first. Then it can open when the Mac starts.');
        fs.mkdirSync(path.dirname(LOGIN_FILE), { recursive: true });
        fs.writeFileSync(LOGIN_FILE, loginFile(SYSTEM, PROGRAM));
    } else {
        fs.rmSync(LOGIN_FILE, { force: true });
    }
}

/** Did the system open the app, and not a person? Mac users can also add it to the login list by hand. */
const wasOpenedAtLogin = () => process.argv.includes('--hidden') || (MAC && app.getLoginItemSettings().wasOpenedAtLogin);

/** Closes the app and opens it again, now with its window. */
function openAgain() {
    const args = process.argv.slice(1).filter((arg) => arg !== '--hidden');
    if (app.isPackaged && process.env.APPIMAGE) {
        // The unpacked copy goes away with this app, so the new one must be on its way before that.
        app.releaseSingleInstanceLock();
        spawn(PROGRAM, args, { detached: true, stdio: 'ignore' }).unref();
    } else {
        app.relaunch({ execPath: PROGRAM, args });
    }
    app.exit(0);
}

module.exports = { isAtLogin, setAtLogin, wasOpenedAtLogin, openAgain };
