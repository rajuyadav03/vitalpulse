/**
 * try-app.js — Opens the finished app like a new user and checks that it really works.
 *
 *   npm run try      tries the app that "npm run build" left in dist/
 *
 * GitHub does more before anything is published. It takes the files that people download and uses
 * them like a person would. On Windows it also updates the last release and uninstalls the app.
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
const PATIENCE = 90;  // seconds for one page; the computers at GitHub are slow
const LONGEST = 20;   // minutes for everything
const AT_GITHUB = Boolean(process.env.CI);
const WINDOWS = process.platform === 'win32';
const MAC = process.platform === 'darwin';
const FIRST_PAGE = 'Everything stays on this computer';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vitalpulse-try-'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const run = (program, ...options) => execFileSync(program, options, { encoding: 'utf8', timeout: 5 * 60000 });
const attempt = (work) => { try { return work(); } catch { return ''; } };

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
    state.stop = async () => {
        // The portable version is a program that opens another one. Windows must stop both.
        if (WINDOWS) attempt(() => run('taskkill', '/PID', String(app.pid), '/T', '/F'));
        else app.kill();
        await state.over;
        await wait(1000);
    };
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
            socket.onclose = () => reject(new Error('The page was closed.'));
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

/** Waits until the page shows these words. */
async function shows(name, app, words) {
    let text = '';
    for (let second = 0; second < PATIENCE && app.running && !text.includes(words); second++) {
        await wait(1000);
        text = await ask('document.body.innerText').catch(() => '') || '';
    }
    check(name, text.includes(words), `It says: ${text.slice(0, 300)}`);
}

/* ─────────── What people download ─────────── */

const setup = () => run(path.join(DIST, 'VitalPulse-Setup.exe'), '/S'); // /S: without a window
const INSTALLED = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'vitalpulse', 'VitalPulse.exe');

/** The installer of version 1 crashes about every second time, by itself. Then it works a moment later. */
async function installOld(file) {
    for (let time = 1; time <= 20; time++) {
        console.log(`\nFirst the last release, time ${time}: ${file}`);
        if (attempt(() => { run(file, '/S'); return 'done'; })) return;
        await wait(2000);
    }
    throw new Error('The last release could not be installed.');
}

/** Drags the app out of the disk image. */
function fromDiskImage(arch) {
    const disk = path.join(folder, `disk-${arch}`);
    const app = '/Applications/VitalPulse.app';
    fs.rmSync(app, { recursive: true, force: true });
    run('hdiutil', 'attach', '-nobrowse', '-mountpoint', disk, path.join(DIST, `VitalPulse-Mac-${arch}.dmg`));
    run('cp', '-R', path.join(disk, 'VitalPulse.app'), app);
    run('hdiutil', 'detach', disk);
    return path.join(app, 'Contents', 'MacOS', 'VitalPulse');
}

/** The programs to try, each one ready to open. */
async function* programs() {
    if (!AT_GITHUB) {
        yield path.join(DIST, ...{
            win32: ['win-unpacked', 'VitalPulse.exe'],
            darwin: [process.arch === 'arm64' ? 'mac-arm64' : 'mac', 'VitalPulse.app', 'Contents', 'MacOS', 'VitalPulse'],
            linux: ['linux-unpacked', 'vitalpulse'],
        }[process.platform]);
    } else if (WINDOWS) {
        yield path.join(DIST, 'VitalPulse-Portable.exe');
        for (const file of fs.existsSync(LAST_RELEASE) ? fs.readdirSync(LAST_RELEASE) : []) await installOld(path.join(LAST_RELEASE, file));
        setup();
        yield INSTALLED;
    } else if (MAC) {
        yield fromDiskImage('arm64');
        yield fromDiskImage('x64');
    } else {
        const file = path.join(DIST, 'VitalPulse-Linux.AppImage');
        fs.chmodSync(file, 0o755);
        yield file;
    }
}

/* ─────────── The checks ─────────── */

const CURRENT = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion';
const LOGIN_LIST = `${CURRENT}\\Run`;
const LOGIN_SWITCHES = `${CURRENT}\\Explorer\\StartupApproved\\Run`; // what people turn on and off in Windows itself
const TURNED_OFF = '030000000000000000000000';
const loginList = () => attempt(() => run('reg', 'query', LOGIN_LIST));
const opensAtLogin = (program) => loginList().split('\n').some((line) => line.includes(path.basename(program)) && line.includes('--hidden'));
const loginSwitch = () => ask('window.api.settings.get().then(({ startAtLogin }) => startAtLogin)');

// A Mac and Linux have a file for this.
const LOGIN_FILE = MAC
    ? path.join(os.homedir(), 'Library', 'LaunchAgents', 'com.vitalpulse.app.plist')
    : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'autostart', 'vitalpulse.desktop');

/** Opens the app like the computer does at login. Gives back the numbers of the programs that run then. */
async function openLikeAtLogin() {
    const session = MAC && `gui/${process.getuid()}`;
    if (MAC) run('launchctl', 'bootstrap', session, LOGIN_FILE);
    else execFileSync('gio', ['launch', LOGIN_FILE], { stdio: 'ignore', timeout: 60000 }); // with an output, this would wait until the app ends
    await wait(8000);
    const running = attempt(() => run('pgrep', '-if', 'vitalpulse.* --hidden'));
    attempt(() => (MAC ? run('launchctl', 'bootout', `${session}/com.vitalpulse.app`) : run('pkill', '-if', 'vitalpulse.* --hidden')));
    return running;
}

async function tryDelete(app) {
    await ask('window.api.data.deleteAll("DELETE")').catch(() => null);
    await app.over;
    await shows('Without its data the app opens again as new', { running: true }, FIRST_PAGE);
    await ask('window.api.app.quit()').catch(() => null);
    while (await openPages().catch(() => null)) await wait(500);
    await wait(2000);
}

/** The setup, the clipboard and the login list. */
async function trySetup(app, program) {
    await shows('It opens again', app, FIRST_PAGE);
    await ask('document.querySelector(".setup .button.primary").click()').catch(() => null);
    await shows('One click finishes the setup', app, 'You are ready');

    const copied = await ask(`(() => {
        const picture = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
        picture.getContext('2d').fillRect(0, 0, 40, 30);
        return window.api.insights.copyPicture(picture.toDataURL('image/png')).then(() => 'copied', (err) => err.message);
    })()`);
    check('A picture can be copied', copied === 'copied', copied);
    if (!WINDOWS) {
        check('The switch for login is on', await loginSwitch() === true);
        const running = await openLikeAtLogin();
        check('The computer opens it at login', running !== '', attempt(() => fs.readFileSync(LOGIN_FILE, 'utf8')));
        await ask('window.api.settings.startAtLogin(false)');
        check('Turned off, nothing is left of it', await loginSwitch() === false && !fs.existsSync(LOGIN_FILE));
    } else {
        const width = run('powershell', '-NoProfile', '-Sta', '-Command', '(Get-Clipboard -Format Image).Width').trim();
        check('The copied picture can be pasted', width === '40', `Its width is "${width}".`);
        check('Windows opens it at login, near the clock', opensAtLogin(program) && await loginSwitch() === true, loginList());
        run('reg', 'add', LOGIN_SWITCHES, '/v', 'com.vitalpulse.app', '/t', 'REG_BINARY', '/d', TURNED_OFF, '/f');
        check('Turned off in Windows, it is also off in the app', await loginSwitch() === false);
    }
}

async function tryUpdate(app) {
    check('The app is still running', app.running);
    setup();
    await wait(1000);
    check('An update closes the open app', !app.running);
    check('An update keeps the login list', opensAtLogin(INSTALLED), loginList());
}

async function tryApp(program) {
    console.log(`\nThis opens ${program}`);
    const data = fs.mkdtempSync(path.join(folder, 'data-'));

    let app = start(program, data);
    await shows('The first page is there', app, FIRST_PAGE);
    const said = await ask('window.api.app.info().then((info) => info.version)').catch((err) => err.message);
    check(`It is version ${version}`, said === version, said);
    check('The database was made', fs.existsSync(path.join(data, 'vitalpulse.db')));
    if (AT_GITHUB) {
        await tryDelete(app);
        app = start(program, data);
        await trySetup(app, program);
        if (program === INSTALLED) await tryUpdate(app);
    }
    check('It did not stop by itself', app.running || program === INSTALLED);
    await app.stop();

    app = start(program, data, '--hidden');
    while (app.running && !await openPages().catch(() => null)) await wait(500);
    await wait(5000);
    const pages = await openPages().catch((err) => [err.message]);
    check('Opened at login, it needs no window', app.running && pages.length === 0, JSON.stringify(pages));
    if (AT_GITHUB && WINDOWS) check('It does not turn itself on again', run('reg', 'query', LOGIN_SWITCHES).includes(TURNED_OFF));

    // People open it again when they do not see it.
    const second = start(program, data, '--remote-debugging-port=0');
    await shows('Opened again, it shows its window', app, AT_GITHUB ? 'You are ready' : FIRST_PAGE);
    await Promise.race([second.over, wait(30000)]);
    check('It never runs twice', !second.running && app.running);
    await app.stop();
}

async function tryUninstall() {
    const home = path.dirname(INSTALLED);
    run(path.join(home, 'Uninstall VitalPulse.exe'), '/S');
    // The uninstaller answers at once and does its work after that.
    for (let second = 0; second < 40 && (fs.existsSync(home) || opensAtLogin(INSTALLED)); second++) await wait(1000);
    check('Uninstalling removes the program', !fs.existsSync(home), attempt(() => fs.readdirSync(home).join(', ')));
    check('Uninstalling takes it off the login list', !opensAtLogin(INSTALLED), loginList());
}

async function main() {
    for await (const program of programs()) await tryApp(program);
    if (AT_GITHUB && WINDOWS) await tryUninstall();
}

setTimeout(() => { console.error('This took too long.'); process.exit(1); }, LONGEST * 60000).unref();

main().catch((err) => {
    console.error(err);
    results.push(false);
}).finally(() => {
    // A file that is still in use stays, and the system cleans it up.
    attempt(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }));
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
});
