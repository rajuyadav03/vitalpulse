// Makes the pictures of the app again. It needs a computer with a graphics card.
//
//   npx electron tools/pictures icons      the app icon and the icons near the clock
//   npx electron tools/pictures scenery    the mountain lake (some minutes)
//   npx electron tools/pictures stills     the small scenery and the still stretches;
//                                          start "npm run dev:renderer" first

const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { ico } = require('./ico');

const ROOT = path.join(__dirname, '..', '..');
const SCENES = 'renderer/src/assets/scenes';
const DEV_PAGE = 'http://localhost:5173/';

const source = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const bytes = (url) => Buffer.from(url.split(',')[1], 'base64');

function save(place, data) {
    const file = path.join(process.env.PICTURES_OUT || ROOT, place);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    console.log(place, `${Math.round(data.length / 1024)} KB`);
}

/** Opens a page outside of the screen and gives a function that runs code in it. */
async function openPage(address, ...scripts) {
    const window = new BrowserWindow({ width: 1000, height: 700, x: -4000, y: 0, show: false, webPreferences: { backgroundThrottling: false } });
    await window.loadURL(address);
    window.showInactive();
    const run = (code) => window.webContents.executeJavaScript(code);
    for (const name of scripts) await run(`${source(name)};0`);
    return run;
}

async function icons() {
    const run = await openPage('data:text/html,<body></body>', 'icons.js');
    const night = `data:image/webp;base64,${fs.readFileSync(path.join(ROOT, SCENES, 'night.webp')).toString('base64')}`;
    await run(`window.night = new Image(); night.src = ${JSON.stringify(night)}; night.decode()`);
    const png = async (code) => bytes(await run(`${code}.toDataURL('image/png')`));
    const points = async (size) => bytes(await run(`(() => {
        const { data } = icon(${size}, night).getContext('2d').getImageData(0, 0, ${size}, ${size});
        let text = '';
        for (const value of data) text += String.fromCharCode(value);
        return 'points,' + btoa(text);
    })()`));

    const pictures = [];
    for (const size of [16, 20, 24, 32, 40, 48, 64, 128]) pictures.push({ size, points: await points(size) });
    pictures.push({ size: 256, png: await png('icon(256, night)') });
    save('assets/icon.ico', ico(pictures));
    save('assets/icon.png', await png('icon(512, night)'));
    save('assets/icon-mac.png', await png('macIcon(1024, night)'));
    save('assets/tray.png', await png('icon(32, night)'));
    save('assets/trayTemplate.png', await png('macTray(18)'));
    save('assets/trayTemplate@2x.png', await png('macTray(36)'));
    save('renderer/public/favicon.png', await png('icon(48, night)'));
}

async function scenery() {
    const run = await openPage('data:text/html,<body></body>', 'scenery.js');
    const [width, height, fine] = (process.env.PICTURES_SIZE || '2560x1440x3').split('x').map(Number);
    const webp = async (code) => bytes(await run(`(() => {
        const picture = ${code};
        const copy = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height });
        copy.getContext('2d').drawImage(picture, 0, 0);
        return copy.toDataURL('image/webp', 0.84);
    })()`));
    for (const time of ['dawn', 'day', 'dusk', 'night']) {
        save(`${SCENES}/${time}.webp`, await webp(`paintLake(${JSON.stringify(source('scenery.glsl'))}, '${time}', ${width}, ${height}, ${fine})`));
    }
    save(`${SCENES}/front.webp`, await webp(`paintPines(${width}, ${height})`));
}

async function stills() {
    const run = await openPage(DEV_PAGE);
    const small = await run(`import('/src/scene/engine.js').then(async ({ snapshot }) => {
        const made = {};
        for (const time of ['dawn', 'day', 'dusk', 'night']) {
            made[time] = (await snapshot(time, { x: 0.55, y: 0.5, left: 0.5, top: 0.5, zoom: 1 }, 280, 440)).toDataURL('image/webp', 0.88);
        }
        return made;
    })`);
    for (const [time, url] of Object.entries(small)) save(`${SCENES}/small-${time}.webp`, bytes(url));
    const moves = await run(`Promise.all(['engine', 'poses', 'stills'].map((name) => import('/src/figure/' + name + '.js'))).then(async ([{ FigureEngine }, { POSES }, { stillMoment }]) => {
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'position: fixed; left: 0; top: 0; width: 500px; height: 500px';
        document.body.append(canvas);
        const engine = new FigureEngine(canvas);
        await engine.ready;
        engine.rest(); // from here on, only we draw
        Object.assign(engine, { ring: 0.55, before: null, startedAt: 0, begun: 0 });
        const made = {};
        for (const move of Object.keys(POSES)) {
            engine.move = move;
            engine.draw(stillMoment(move) * 1000);
            const copy = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
            copy.getContext('2d').drawImage(canvas, 0, 0);
            made[move] = copy.toDataURL('image/webp', 0.82);
        }
        return made;
    })`);
    for (const [move, url] of Object.entries(moves)) save(`renderer/src/assets/moves/${move}.webp`, bytes(url));
}

const jobs = { icons, scenery, stills };
app.whenReady().then(async () => {
    const job = jobs[process.argv.find((word) => word in jobs)];
    if (!job) throw new Error(`Choose one of: ${Object.keys(jobs).join(', ')}`);
    await job();
    app.exit(0);
}).catch((err) => {
    console.error(err.message);
    app.exit(1);
});
