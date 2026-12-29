/**
 * main.js — Starts the app. Closing the window keeps VitalPulse running near the clock.
 */

const { app, BrowserWindow, dialog, Menu, nativeTheme, WebContentsView } = require('electron');
const path = require('path');

// For development and tests: use another data folder, so your real data is not touched.
if (!app.isPackaged) {
    require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
    if (process.env.VITALPULSE_DATA_DIR) app.setPath('userData', path.resolve(process.env.VITALPULSE_DATA_DIR));
}

process.on('uncaughtException', (err) => console.error('Unexpected error:', err));
process.on('unhandledRejection', (reason) => console.error('Unexpected error:', reason));

const REST_AFTER = 5 * 60000; // a closed window gives its memory back after this time
const TIDY_AFTER = 20000;     // the last window is gone for this time: tidy up

let mainWindow = null;
let tray = null;
let core = null;
let restTimer = null;
let tidyTimer = null;
let isQuitting = false;

function createWindow({ hidden = false } = {}) {
    const win = require('./windows').createMainWindow({ hidden });
    mainWindow = win;
    core.setWindow(win);
    win.on('close', (event) => {
        if (isQuitting) return;
        event.preventDefault();
        win.hide();
        restSoon();
        if (!core.db.getValue('toldAboutTray')) {
            core.db.setValue('toldAboutTray', true);
            tray.balloon('VitalPulse is still running', 'Find it near the clock. Right-click the icon to quit.');
        }
    });
    win.on('closed', () => {
        if (mainWindow !== win) return;
        mainWindow = null;
        core.setWindow(null);
    });
    if (hidden) restSoon();
}

function openWindow() {
    if (!core || isQuitting) return;
    clearTimeout(restTimer);
    if (!mainWindow) { createWindow(); return; }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
}

/**
 * Near the clock the app needs no window. First it is only hidden, so it opens again at once.
 * After some minutes it is closed for real: then VitalPulse needs only half of the memory.
 */
function restSoon() {
    clearTimeout(restTimer);
    restTimer = setTimeout(() => {
        if (!mainWindow || mainWindow.isVisible() || mainWindow.isMinimized()) return;
        if (core.needsWindow()) restSoon();
        else mainWindow.destroy();
    }, REST_AFTER);
}

/**
 * The graphics part of the app keeps the pictures of closed windows, often more than 100 MB.
 * It forgets them when it hears that memory is short. Only a page can send this signal,
 * so there is one for a moment, without a window.
 */
function tidySoon() {
    clearTimeout(tidyTimer);
    tidyTimer = setTimeout(async () => {
        if (isQuitting || BrowserWindow.getAllWindows().length) return;
        const { webContents } = new WebContentsView();
        try {
            webContents.debugger.attach();
            await webContents.debugger.sendCommand('Memory.simulatePressureNotification', { level: 'critical' });
        } catch (err) {
            console.error('Could not tidy up:', err.message); // the app only needs more memory then
        }
        webContents.close();
    }, TIDY_AFTER);
}

function quit() {
    isQuitting = true;
    app.quit();
}

function start() {
    const db = require('../services/dbService');
    const { createCore } = require('./core');
    const { registerIpc } = require('./ipc');
    const { createTray } = require('./tray');
    const { wasOpenedAtLogin } = require('./launch');

    app.setAppUserModelId('com.vitalpulse.app');
    if (process.platform !== 'darwin' && process.env.NODE_ENV !== 'development') Menu.setApplicationMenu(null);

    try {
        db.init(app.getPath('userData'));
    } catch (err) {
        dialog.showErrorBox('VitalPulse could not open its data', `${err.message}\n\nYour data file was not deleted. It is in:\n${app.getPath('userData')}`);
        app.exit(1);
        return;
    }

    core = createCore({ onChange: () => tray && tray.update(), wakeWindow: () => createWindow({ hidden: true }) });
    registerIpc(core, { quitting: quit, open: openWindow });
    nativeTheme.themeSource = db.getSettings().theme;

    if (!wasOpenedAtLogin()) createWindow();
    core.start();
    tray = createTray({ core, open: openWindow, quit });
}

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on('second-instance', openWindow);
    app.on('activate', openWindow);
    app.on('window-all-closed', tidySoon); // and keep running near the clock
    app.on('before-quit', () => { isQuitting = true; });
    app.on('will-quit', () => {
        if (core) core.stop();
        if (tray) tray.destroy();
        require('../services/dbService').close();
    });
    app.whenReady().then(start);
}
