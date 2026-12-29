/**
 * try-app.js — Starts the finished app like a new user and checks that it really works.
 * GitHub runs it on Windows, Mac and Linux before anything is published.
 *
 *   node tools/try-app.js [folder of the finished app, normally dist]
 */

const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIST = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist'));
const PORT = 9341;
const PATIENCE = 90; // seconds; the computers at GitHub are slow
const PROGRAM = {
    win32: ['win-unpacked', 'VitalPulse.exe'],
    darwin: [process.arch === 'arm64' ? 'mac-arm64' : 'mac', 'VitalPulse.app', 'Contents', 'MacOS', 'VitalPulse'],
    linux: ['linux-unpacked', 'vitalpulse'],
}[process.platform];
const LOGIN_LIST = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vitalpulse-try-'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
function check(name, good, more = '') {
    results.push(good);
    console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : more);
}

function start(...more) {
    const options = [`--user-data-dir=${data}`, `--remote-debugging-port=${PORT}`, ...more];
    if (process.platform === 'linux') options.push('--no-sandbox'); // not possible on the computers at GitHub
    const app = spawn(path.join(DIST, ...PROGRAM), options, { stdio: 'inherit' });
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
            socket.onmessage = ({ data: answer }) => resolve(JSON.parse(answer).result?.result?.value);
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

async function main() {
    let app = start();
    const first = await read(app, 'Everything stays on this computer');
    check('The first page is there', first.includes('Everything stays on this computer'), `It says: ${first.slice(0, 300)}`);
    const version = await ask('window.api.app.info().then((info) => info.version)').catch((err) => err.message);
    check('The page can talk to the app', version === require('../package.json').version, version);
    check('The database was made', fs.existsSync(path.join(data, 'vitalpulse.db')));

    if (process.env.CI) { // this changes the computer, so never at home
        await ask('document.querySelector(".setup .button.primary").click()').catch(() => null);
        check('One click finishes the setup', (await read(app, 'You are ready')).includes('You are ready'));
        if (process.platform === 'win32') {
            const list = execFileSync('reg', ['query', LOGIN_LIST], { encoding: 'utf8' });
            check('Windows opens it at login, near the clock', /VitalPulse\.exe.*--hidden/i.test(list), list);
        }
    }
    check('The app is still running', app.running);
    await app.stop();

    app = start('--hidden');
    await wait(6000);
    const pages = await openPages().catch((err) => [err.message]);
    check('Opened at login, it needs no window', app.running && pages.length === 0, JSON.stringify(pages));
    await app.stop();
    process.exit(results.every(Boolean) ? 0 : 1);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
