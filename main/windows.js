/**
 * windows.js — Creates the windows: the app, the break screen, and the small ones
 * (corner card, tiny hint, focus timer) that never take the keyboard away from your work.
 */

const { app, BrowserWindow, screen, shell } = require('electron');
const path = require('path');

const DEV = process.env.NODE_ENV === 'development' && !app.isPackaged;
const DEV_URL = 'http://localhost:5173';
const INDEX = path.join(__dirname, '..', 'renderer', 'dist', 'index.html');
const ICON = path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const MAC = process.platform === 'darwin';

const NOTICE = { width: 392, height: 164, margin: 16 };
const HINT = { width: 300, height: 76 };
const MINI = { width: 212, height: 64, margin: 16 };

const screenWithMouse = () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint());

/** Options for a small window that floats above the others. */
const floating = {
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
};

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

function createMainWindow({ hidden }) {
    const { workArea } = screen.getPrimaryDisplay();
    const win = create('/', {
        width: Math.min(1200, workArea.width - 24),
        height: Math.min(840, workArea.height - 24),
        minWidth: 880,
        minHeight: 600,
        backgroundColor: '#0c2428', // like the scenery, so nothing flashes at the start
        paintWhenInitiallyHidden: !hidden, // a window that is only there for the sound draws nothing
        ...(MAC ? { titleBarStyle: 'hiddenInset' } : { frame: false }),
    });
    win.once('ready-to-show', () => { if (!hidden) win.show(); });
    return win;
}

const corner = ({ workArea }, height) => ({
    width: NOTICE.width,
    height,
    x: workArea.x + workArea.width - NOTICE.width - NOTICE.margin,
    y: workArea.y + workArea.height - height - NOTICE.margin,
});

/** A small card in the corner. */
function createNoticeWindow({ dark, height = NOTICE.height }) {
    const win = create('/notice', { ...floating, ...corner(screenWithMouse(), height), backgroundColor: dark ? '#18211f' : '#ffffff' });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.once('ready-to-show', () => win.showInactive());
    return win;
}

/** The next card can need more or less room. It keeps standing on the same corner. */
function resizeNotice(win, height = NOTICE.height) {
    if (win.getBounds().height !== height) win.setBounds(corner(screen.getDisplayMatching(win.getBounds()), height));
}

/** One line at the top of the screen for a few seconds. The mouse goes through it. */
function createHintWindow(kind) {
    const { workArea } = screenWithMouse();
    const win = create(`/hint-${kind}`, {
        ...floating,
        ...HINT,
        x: Math.round(workArea.x + (workArea.width - HINT.width) / 2),
        y: workArea.y + 14,
        transparent: true,
        hasShadow: false,
        focusable: false,
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    win.once('ready-to-show', () => win.showInactive());
    return win;
}

/** The focus time on top of other windows. You can drag it anywhere. */
function createMiniWindow(place) {
    const { workArea } = screen.getPrimaryDisplay();
    const seen = place && screen.getAllDisplays().some(({ workArea: a }) => place.x >= a.x && place.y >= a.y && place.x + MINI.width <= a.x + a.width && place.y + MINI.height <= a.y + a.height);
    const win = create('/mini', {
        ...floating,
        width: MINI.width,
        height: MINI.height,
        x: seen ? place.x : workArea.x + workArea.width - MINI.width - MINI.margin,
        y: seen ? place.y : workArea.y + MINI.margin,
        backgroundColor: '#0f1d1a',
    });
    win.setAlwaysOnTop(true, 'floating');
    return win;
}

function createBreakWindow() {
    const { bounds } = screenWithMouse();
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

module.exports = { createMainWindow, createNoticeWindow, resizeNotice, createHintWindow, createMiniWindow, createBreakWindow, isOwnPage };
