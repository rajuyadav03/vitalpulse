/**
 * try-app.js — Opens the finished app like a new user and checks that it really works.
 *
 *   npm run try      tries the app that "npm run build" left in dist/
 *
 * GitHub does more before anything is published. It takes the files that people download and installs
 * them. On Windows it also updates the last release and uninstalls the app at the end.
 * That changes the computer, so it never happens at home.
 */

const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { version } = require('../package.json');

const DIST = path.join(__dirname, '..', 'dist');
const LAST_RELEASE = path.join(__dirname, '..', 'last');
const PORT = 9341;
const PATIENCE = 90; // seconds; the computers at GitHub are slow
const AT_GITHUB = Boolean(process.env.CI);
const WINDOWS = process.platform === 'win32';
const LOGIN_LIST = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vitalpulse-try-'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const run = (program, ...options) => execFileSync(program, options, { encoding: 'utf8' });

const results = [];
function check(name, good, more = '') {
    results.push(good);
    console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : more);
}

/* ─────────── The running app ─────────── */

function start(program, data, ...more) {
    const options = [`--user-data-dir=${data}`, `--remote-debugging-port=${PORT}`, ...more];
    if (process.platform === 'linux') options.push('--no-sandbox'); // not possible on the computers at GitHub
    const app = spawn(program, options, { stdio: 'inherit' });
    const state = { running: true };
    state.over = new Promise((resolve) => {
        app.on('error', (err) => { console.error(err.message); state.running = false; resolve(); });
        app.on('exit', () => { state.running = false; resolve(); });
    });
    state.stop = async () => { app.kill(); await state.over; await wait(1000); };
    return state;
}

const openPages = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).filter(({ type }) => type === 'page');

/** Runs a line of code in the open page of the app. */
async function ask(code) {
    const [page] = await openPages();
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    try {
        return await new Promise((resolve, reject) => {
            socket.onerror = () => reject(new Error('The page did not answer.'));
            socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true } }));
            socket.onmessage = ({ data }) => {
                const { result, exceptionDetails } = JSON.parse(data).result || {};
                resolve(exceptionDetails ? exceptionDetails.exception?.description : result?.value);
            };
        });
    } finally {
        socket.close();
    }
}

/** Waits until the page shows these words. Gives back the text of the page. */
async function read(app, words) {
    let text = '';
    for (let second = 0; second < PATIENCE && app.running && !text.includes(words); second++) {
        await wait(1000);
        text = await ask('document.body.innerText').catch(() => '') || '';
    }
    return text;
}

/* ─────────── What people download ─────────── */

const setup = () => run(path.join(DIST, 'VitalPulse-Setup.exe'), '/S'); // /S: without a window
const INSTALLED = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'vitalpulse');

/** Which apps open with Windows? */
function loginList() {
    try { return run('reg', 'query', LOGIN_LIST); } catch { return ''; }
}
const opensAtLogin = () => /VitalPulse\.exe.*--hidden/i.test(loginList());

/** Drags the app out of the disk image. */
function fromDiskImage(arch) {
    const disk = path.join(folder, `disk-${arch}`);
    const app = path.join(folder, `VitalPulse-${arch}.app`);
    run('hdiutil', 'attach', '-nobrowse', '-mountpoint', disk, path.join(DIST, `VitalPulse-Mac-${arch}.dmg`));
    run('cp', '-R', path.join(disk, 'VitalPulse.app'), app);
    run('hdiutil', 'detach', disk);
    return path.join(app, 'Contents', 'MacOS', 'VitalPulse');
}

/** The programs to try. */
function programs() {
    if (!AT_GITHUB) {
        return [path.join(DIST, ...{
            win32: ['win-unpacked', 'VitalPulse.exe'],
            darwin: [process.arch === 'arm64' ? 'mac-arm64' : 'mac', 'VitalPulse.app', 'Contents', 'MacOS', 'VitalPulse'],
            linux: ['linux-unpacked', 'vitalpulse'],
        }[process.platform])];
    }
    if (process.platform === 'darwin') return ['arm64', 'x64'].map(fromDiskImage);
    if (process.platform === 'linux') {
        const file = path.join(DIST, 'VitalPulse-Linux.AppImage');
        fs.chmodSync(file, 0o755);
        return [file];
    }
    for (const file of fs.existsSync(LAST_RELEASE) ? fs.readdirSync(LAST_RELEASE) : []) {
        console.log('First the last release:', file);
        run(path.join(LAST_RELEASE, file), '/S');
    }
    setup();
    return [path.join(INSTALLED, 'VitalPulse.exe')];
}

/* ─────────── The checks ─────────── */

/** Things that change the computer: the setup, the clipboard, and an update while the app is open. */
async function tryMore(app) {
    await ask('document.querySelector(".setup .button.primary").click()').catch(() => null);
    check('One click finishes the setup', (await read(app, 'You are ready')).includes('You are ready'));

    const copied = await ask(`(() => {
        const picture = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
        picture.getContext('2d').fillRect(0, 0, 40, 30);
        return window.api.insights.copyPicture(picture.toDataURL('image/png')).then(() => 'copied', (err) => err.message);
    })()`);
    check('A picture can be copied', copied === 'copied', copied);
    if (!WINDOWS) return;
    const width = run('powershell', '-NoProfile', '-Sta', '-Command', '(Get-Clipboard -Format Image).Width').trim();
    check('The copied picture can be pasted', width === '40', `Its width is "${width}".`);

    check('Windows opens it at login, near the clock', opensAtLogin(), loginList());
    check('The app is still running', app.running);
    setup();
    await wait(1000);
    check('An update closes the open app', !app.running);
    check('An update keeps it on the login list', opensAtLogin(), loginList());
}

async function tryApp(program) {
    console.log(`\nThis opens ${program}`);
    const data = fs.mkdtempSync(path.join(folder, 'data-'));

    let app = start(program, data);
    const first = await read(app, 'Everything stays on this computer');
    check('The first page is there', first.includes('Everything stays on this computer'), `It says: ${first.slice(0, 300)}`);
    const said = await ask('window.api.app.info().then((info) => info.version)').catch((err) => err.message);
    check(`It is version ${version}`, said === version, said);
    check('The database was made', fs.existsSync(path.join(data, 'vitalpulse.db')));
    if (AT_GITHUB) await tryMore(app);
    else check('The app is still running', app.running);
    await app.stop();

    app = start(program, data, '--hidden');
    await wait(6000);
    const pages = await openPages().catch((err) => [err.message]);
    check('Opened at login, it needs no window', app.running && pages.length === 0, JSON.stringify(pages));
    await app.stop();
}

async function tryUninstall() {
    run(path.join(INSTALLED, 'Uninstall VitalPulse.exe'), '/S');
    // The uninstaller answers at once and does its work after that.
    for (let second = 0; second < 40 && (fs.existsSync(INSTALLED) || opensAtLogin()); second++) await wait(1000);
    check('Uninstalling removes the program', !fs.existsSync(INSTALLED), fs.existsSync(INSTALLED) ? fs.readdirSync(INSTALLED).join(', ') : '');
    check('Uninstalling takes it off the login list', !opensAtLogin(), loginList());
}

async function main() {
    for (const program of programs()) await tryApp(program);
    if (AT_GITHUB && WINDOWS) await tryUninstall();
}

main().catch((err) => {
    console.error(err);
    results.push(false);
}).finally(() => {
    try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch { /* still in use: the system cleans it up */ }
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
});
