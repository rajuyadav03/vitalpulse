/**
 * main.js — Starts the app. Closing the window keeps VitalPulse running near the clock.
 */

const { app, dialog, Menu, nativeTheme } = require('electron');
const path = require('path');

// For development and tests: use another data folder, so your real data is not touched.
if (!app.isPackaged) {
    require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
    if (process.env.VITALPULSE_DATA_DIR) app.setPath('userData', path.resolve(process.env.VITALPULSE_DATA_DIR));
}

process.on('uncaughtException', (err) => console.error('Unexpected error:', err));
process.on('unhandledRejection', (reason) => console.error('Unexpected error:', reason));

let mainWindow = null;
let tray = null;
let core = null;
let isQuitting = false;

function openWindow() {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
}

function quit() {
    isQuitting = true;
    app.quit();
}

function start() {
    const db = require('../services/dbService');
    const { createMainWindow } = require('./windows');
    const { createCore } = require('./core');
    const { registerIpc } = require('./ipc');
    const { createTray } = require('./tray');

    app.setAppUserModelId('com.vitalpulse.app');
    if (process.platform !== 'darwin' && process.env.NODE_ENV !== 'development') Menu.setApplicationMenu(null);

    try {
        db.init(app.getPath('userData'));
    } catch (err) {
        dialog.showErrorBox('VitalPulse could not open its data', `${err.message}\n\nYour data file was not deleted. It is in:\n${app.getPath('userData')}`);
        app.exit(1);
        return;
    }

    core = createCore({ onChange: () => tray && tray.update() });
    registerIpc(core, { quitting: quit });
    nativeTheme.themeSource = db.getSettings().theme;

    const hidden = process.argv.includes('--hidden');
    mainWindow = createMainWindow({ hidden, dark: nativeTheme.shouldUseDarkColors });
    core.start(mainWindow, { hidden });
    tray = createTray({ core, open: openWindow, quit });

    mainWindow.on('close', (event) => {
        if (isQuitting) return;
        event.preventDefault();
        mainWindow.hide();
        if (!db.getValue('toldAboutTray')) {
            db.setValue('toldAboutTray', true);
            tray.balloon('VitalPulse is still running', 'Find it near the clock. Right-click the icon to quit.');
        }
    });
}

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on('second-instance', openWindow);
    app.on('activate', openWindow);
    app.on('window-all-closed', () => { /* keep running near the clock */ });
    app.on('before-quit', () => { isQuitting = true; });
    app.on('will-quit', () => {
        if (core) core.stop();
        if (tray) tray.destroy();
        require('../services/dbService').close();
    });
    app.whenReady().then(start);
}
