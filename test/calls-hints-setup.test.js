const test = require('node:test');
const assert = require('node:assert/strict');
const BreakEngine = require('../services/breakEngine');
const { appName, appsInUse } = require('../services/activity');
const { cleanSettings, AREAS, DEFAULTS } = require('../services/settingsRules');
const { MOVES, pickMoves, stepsFor } = require('../services/moves');
const { quickSetup } = require('../services/quickSetup');
const { isNewer } = require('../services/version');
const { loginFile, opensAtLogin } = require('../services/loginFile');

const START = new Date(2026, 11, 30, 10, 0).getTime();
const CALL = { reason: 'call', app: 'Zoom' };
const FILM = { reason: 'fullscreen', app: null };

function rig(changes = {}) {
    const engine = new BreakEngine({ ...DEFAULTS, waterEvery: 0, ...changes });
    const events = [];
    engine.on('due', (kind) => events.push(kind));
    engine.on('hint', (kind) => events.push(`hint ${kind}`));
    let now = START;
    engine.tick(now, 0);
    return {
        engine, events, status: () => engine.status(now),
        run(minutes, { idle = 0, ...context } = {}) {
            for (let i = 0; i < minutes * 60; i++) { now += 1000; engine.tick(now, typeof idle === 'function' ? idle(i) : idle, context); }
        },
    };
}

test('a break waits until the call is over, and comes soon after it', () => {
    const r = rig();
    r.run(45, { busy: CALL });
    assert.deepEqual(r.events, []);
    assert.equal(r.status().state, 'busy');
    assert.equal(r.status().busy.app, 'Zoom');
    r.run(0.5);
    assert.deepEqual(r.events, [], 'a moment of peace after the call');
    r.run(0.5);
    assert.deepEqual(r.events, ['eye']);
});

test('sitting in a call without touching the mouse still counts as screen time', () => {
    const r = rig();
    r.run(50, { busy: CALL, idle: (i) => i });
    r.run(1);
    assert.deepEqual(r.events, ['move']);
});

test('a full-screen film holds breaks, but nobody at the computer still means away', () => {
    const r = rig();
    r.run(25, { busy: FILM });
    assert.deepEqual(r.events, []);
    r.run(6, { busy: FILM, idle: (i) => i });
    assert.equal(r.status().state, 'busy');
    r.run(10);
    assert.deepEqual(r.events, [], 'being away was a rest');
});

test('a locked computer is never in a call', () => {
    const r = rig();
    r.run(1, { busy: CALL, locked: true });
    assert.equal(r.status().state, 'away');
});

test('a break that starts at a bad moment can be put back', () => {
    const r = rig();
    r.run(20.1);
    r.engine.putBack();
    r.run(5, { busy: CALL });
    assert.deepEqual(r.events, ['eye']);
    r.run(1);
    assert.deepEqual(r.events, ['eye', 'eye']);
});

test('tiny hints come on time, one at a time, and never just before a break', () => {
    const r = rig({ blinkEvery: 10, postureEvery: 10, eyeEvery: 0, moveEvery: 0 });
    r.run(10.5);
    assert.deepEqual(r.events, ['hint blink']);
    r.run(1);
    assert.deepEqual(r.events, ['hint blink', 'hint posture']);

    const close = rig({ blinkEvery: 19, eyeEvery: 20, moveEvery: 0 });
    close.run(20.1);
    assert.deepEqual(close.events, ['eye']);
});

test('hints wait during focus and calls, and when breaks are off', () => {
    for (const [changes, context] of [[{}, { focusing: true }], [{}, { busy: CALL }], [{ breaksOn: false }, {}]]) {
        const r = rig({ blinkEvery: 5, eyeEvery: 0, moveEvery: 0, ...changes });
        r.run(12, context);
        assert.deepEqual(r.events, []);
    }
});

test('the microphone list of Windows is read correctly', () => {
    const key = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';
    const time = (ms) => `0x${(BigInt(ms) * 10000n + 116444736000000000n).toString(16)}`;
    const entry = (name, start, stop) => `${key}\\${name}\r\n    Value    REG_SZ    Allow\r\n    LastUsedTimeStart    REG_QWORD    ${time(start)}\r\n    LastUsedTimeStop    REG_QWORD    ${stop ? time(stop) : '0x0'}\r\n`;
    const boot = START - 3600000;
    const text = [
        `${key}\r\n    Value    REG_SZ    Allow\r\n`,
        entry('MSTeams_8wekyb3d8bbwe', START, 0),
        entry('NonPackaged\\C:#Program Files#Google#Chrome#Application#chrome.exe', START, START + 1000),
        entry('NonPackaged\\C:#Users#me#AppData#Roaming#Zoom#bin#Zoom.exe', START + 5000, 0),
        entry('NonPackaged\\C:#Old#crashed.exe', boot - 1000, 0),
        `${key}\\Never.Used_abc\r\n    Value    REG_SZ    Deny\r\n`,
    ].join('\r\n');
    assert.deepEqual(appsInUse(text, boot), [{ app: 'Teams', since: START }, { app: 'Zoom', since: START + 5000 }]);
    assert.deepEqual(appsInUse('', boot), []);
    assert.deepEqual(['C:#x#my tool.exe', 'Microsoft.SkypeApp_kzf8qxf38zg5c', ''].map(appName), ['My tool', 'Skype', 'An app']);
});

test('one question sets up only what you picked', () => {
    const eyes = quickSetup(['eyes']).settings;
    assert.deepEqual([eyes.eyeEvery, eyes.moveEvery, eyes.waterEvery, eyes.blinkEvery, eyes.postureEvery], [20, 0, 0, 10, 0]);
    const back = quickSetup(['back', 'water']);
    assert.deepEqual([back.settings.eyeEvery, back.settings.moveEvery, back.settings.waterEvery, back.settings.postureEvery], [0, 50, 60, 25]);
    assert.ok(back.promises.some((p) => p.text === 'Stretches for your back'));
    const nothing = quickSetup([]).settings;
    assert.deepEqual([nothing.eyeEvery, nothing.moveEvery, nothing.waterEvery, nothing.blinkEvery], [20, 50, 90, 0]);
    for (const area of AREAS) {
        const { settings, promises } = quickSetup([area]);
        assert.ok(promises.length > 0, area);
        assert.deepEqual(cleanSettings(settings), settings, 'every suggested value is allowed');
    }
});

test('stretches fit the areas you picked, change every time and always get you up', () => {
    const general = MOVES.filter((m) => m.areas.includes('energy')).map((m) => m.id);
    for (const areas of [[], ['neck'], ['wrists'], ['stress'], ['neck', 'back'], ['eyes', 'water'], AREAS]) {
        for (let turn = 0; turn < 12; turn++) {
            const ids = pickMoves(areas, turn, 3).map((m) => m.id);
            assert.equal(new Set(ids).size, 3, `${areas} ${turn}: ${ids}`);
            assert.ok(ids.some((id) => general.includes(id)), `${areas} ${turn}: ${ids}`);
        }
        assert.notDeepEqual(pickMoves(areas, 0, 3), pickMoves(areas, 1, 3));
    }
    const neck = pickMoves(['neck'], 0, 3).map((m) => MOVES.find((x) => x.id === m.id));
    assert.ok(neck.filter((m) => m.areas.includes('neck')).length >= 2);
    assert.equal(pickMoves(['stress', 'neck'], 1, 3).at(-1).id, 'breathe');
    assert.deepEqual([30, 60, 120, 600].map(stepsFor), [1, 2, 3, 5]);
});

test('versions are compared by number', () => {
    assert.ok(isNewer('v2.10.0', '2.9.3'));
    assert.ok(isNewer('v3.0.0', '2.9.3'));
    for (const other of ['v2.9.3', '2.9.2', 'v1.0.7', 'latest', '', null, 'v3.0.0-beta.1']) assert.ok(!isNewer(other, '2.9.3'), String(other));
});

test('the file for login names the program, also with strange signs in its path', () => {
    assert.match(loginFile('darwin', '/Applications/Rock & Roll/VitalPulse'), /<string>\/Applications\/Rock &#38; Roll\/VitalPulse<\/string>\s+<string>--hidden<\/string>/);
    assert.ok(loginFile('linux', '/home/asha/"my" apps/100%/$1.AppImage').includes(String.raw`Exec="/home/asha/\\"my\\" apps/100%%/\\$1.AppImage" --hidden`));
    for (const system of ['darwin', 'linux']) {
        assert.ok(opensAtLogin(system, loginFile(system, '/a/app'), '/a/app'));
        assert.ok(!opensAtLogin(system, loginFile(system, '/a/app'), '/moved/app'), 'the program is somewhere else now');
    }
    const linux = loginFile('linux', '/a/app');
    for (const off of [linux.replace('enabled=true', 'enabled=false'), `${linux}Hidden=true\n`]) assert.ok(!opensAtLogin('linux', off, '/a/app'), 'the desktop turned it off');
});

test('new settings are checked like the old ones', () => {
    assert.deepEqual(cleanSettings({ areas: ['neck', 'moon', 'neck', 7], ignoredApps: [' Krisp ', '', 5], checkInAt: '25:00', scene: 'mars', soundVolume: 400, blinkEvery: 1 }),
        { areas: ['neck'], ignoredApps: ['Krisp'], soundVolume: 100, blinkEvery: 3 });
    assert.deepEqual(cleanSettings({ checkInAt: '', areas: 'neck', ignoredApps: null, blinkEvery: 0 }), { checkInAt: '', blinkEvery: 0 });
});
