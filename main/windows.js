/**
 * windows.js — Creates the three windows: the app, the corner card and the break screen.
 */

const { app, BrowserWindow, screen, shell } = require('electron');
const path = require('path');

const DEV = process.env.NODE_ENV === 'development' && !app.isPackaged;
const DEV_URL = 'http://localhost:5173';
const INDEX = path.join(__dirname, '..', 'renderer', 'dist', 'index.html');
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');
const MAC = process.platform === 'darwin';

const NOTICE = { width: 392, height: 164, margin: 16 };

function create(route, options) {
    const win = new BrowserWindow({
        icon: ICON,
        show: false,
        ...options,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    // The app never leaves its own page. Links open in the normal browser.
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://')) shell.openExternal(url);
        return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (event, url) => {
        if (!isOwnPage(url)) event.preventDefault();
    });

    if (DEV) win.loadURL(`${DEV_URL}/#${route}`);
    else win.loadFile(INDEX, { hash: route });
    return win;
}

function isOwnPage(url) {
    if (DEV) return url.startsWith(DEV_URL);
    try {
        return new URL(url).protocol === 'file:' && url.split('#')[0].endsWith('/renderer/dist/index.html');
    } catch {
        return false;
    }
}

function createMainWindow({ hidden, dark }) {
    const win = create('/', {
        width: 1160,
        height: 800,
        minWidth: 880,
        minHeight: 600,
        backgroundColor: dark ? '#0e1514' : '#f2f6f4',
        ...(MAC ? { titleBarStyle: 'hiddenInset' } : { frame: false }),
    });
    win.once('ready-to-show', () => { if (!hidden) win.show(); });
    return win;
}

/** A small card in the corner. It never takes the keyboard away from your work. */
function createNoticeWindow({ dark }) {
    const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const win = create('/notice', {
        width: NOTICE.width,
        height: NOTICE.height,
        x: workArea.x + workArea.width - NOTICE.width - NOTICE.margin,
        y: workArea.y + workArea.height - NOTICE.height - NOTICE.margin,
        frame: false,
        resizable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        backgroundColor: dark ? '#18211f' : '#ffffff',
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.once('ready-to-show', () => win.showInactive());
    return win;
}

function createBreakWindow() {
    const { bounds } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const win = create('/break', {
        ...bounds,
        frame: false,
        resizable: false,
        minimizable: false,
        movable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        enableLargerThanScreen: true,
        backgroundColor: '#0b2a25',
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    if (MAC) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.once('ready-to-show', () => { win.show(); win.focus(); });
    return win;
}

module.exports = { createMainWindow, createNoticeWindow, createBreakWindow, isOwnPage };
