/**
 * busy.js — Is this a bad moment for a break? (Windows only)
 *
 * In a call: an app is using the microphone or the camera.
 * Full screen: a film, a game or a slide show fills the screen.
 * It only looks when a break is close, and only at the name of the app.
 */

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app } = require('electron');
const { appsInUse } = require('../services/activity');

const WINDOWS = process.platform === 'win32';
const REG = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
const LIST = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\';
const LISTENS_ALL_DAY = 3 * 3600000; // an app that never stops listening is not a call
const LOOK_AGAIN = 10000;

const readDevice = (name) => new Promise((resolve) => {
    execFile(REG, ['query', LIST + name, '/s'], { windowsHide: true, timeout: 5000, maxBuffer: 4 * 1024 * 1024 }, (_err, out) => resolve(out || ''));
});

let askWindows = null;

/** True while something fills the whole screen. Windows itself uses this to hold its messages back. */
function isFullScreen() {
    if (askWindows === null) {
        try {
            const koffi = require('koffi');
            askWindows = koffi.load('shell32.dll').func('int __stdcall SHQueryUserNotificationState(_Out_ int *state)');
        } catch {
            askWindows = false;
        }
    }
    if (!askWindows) return false;
    const state = [0];
    return askWindows(state) === 0 && [2, 3, 4].includes(state[0]);
}

/** For tests: a file with "call:Zoom" or "fullscreen" in it. */
function fake() {
    try {
        const [reason, name = null] = fs.readFileSync(process.env.VITALPULSE_FAKE_BUSY, 'utf8').trim().split(':');
        return { calls: reason === 'call' ? [{ app: name, since: Date.now() }] : [], full: reason === 'fullscreen' };
    } catch {
        return { calls: [], full: false };
    }
}

async function look({ waitInCalls, waitInFullScreen }) {
    if (process.env.VITALPULSE_FAKE_BUSY && !app.isPackaged) return fake();
    if (!WINDOWS) return { calls: [], full: false };
    const lists = waitInCalls ? await Promise.all([readDevice('microphone'), readDevice('webcam')]) : [];
    const started = Date.now() - os.uptime() * 1000;
    return { calls: lists.flatMap((text) => appsInUse(text, started)), full: waitInFullScreen && isFullScreen() };
}

function createBusyWatch(getSettings) {
    let value = null;
    let lookedAt = 0;
    let looking = null;

    async function refresh() {
        const settings = getSettings();
        const { calls, full } = await look(settings);
        const call = settings.waitInCalls && calls.find(({ app: name, since }) => !settings.ignoredApps.includes(name) && Date.now() - since < LISTENS_ALL_DAY);
        if (call) value = { reason: 'call', app: call.app };
        else value = settings.waitInFullScreen && full ? { reason: 'fullscreen', app: null } : null;
        lookedAt = Date.now();
        return value;
    }

    return {
        supported: WINDOWS,
        get: () => value,
        clear() { value = null; },
        /** Look again, unless that was done a moment ago. */
        check(maxAge = LOOK_AGAIN) {
            if (Date.now() - lookedAt < maxAge) return Promise.resolve(value);
            looking = looking || refresh().catch(() => null).finally(() => { looking = null; });
            return looking;
        },
    };
}

module.exports = { createBusyWatch };
