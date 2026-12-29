const test = require('node:test');
const assert = require('node:assert/strict');
const BreakEngine = require('../services/breakEngine');
const FocusTimer = require('../services/focusTimer');
const Scheduler = require('../services/scheduler');

const settings = { breaksOn: true, eyeEvery: 20, moveEvery: 50, waterEvery: 90 };
const START = new Date(2026, 11, 30, 10, 0).getTime();

/** Drives the engine one second at a time. */
function rig(changes = {}) {
    const engine = new BreakEngine({ ...settings, ...changes });
    const events = [];
    let screen = 0;
    engine.on('due', (kind) => events.push(kind));
    engine.on('water', () => events.push('water'));
    engine.on('screen', (s) => { screen += s; });
    let now = START;
    engine.tick(now, 0);
    return {
        engine, events, screen: () => Math.round(screen), now: () => now,
        run(minutes, { idle = 0, ...context } = {}) {
            for (let i = 0; i < minutes * 60; i++) { now += 1000; engine.tick(now, typeof idle === 'function' ? idle(i) : idle, context); }
        },
        jump(minutes) { now += minutes * 60000; engine.tick(now, 0); },
    };
}

test('an eye break comes after 20 minutes of screen time, not before', () => {
    const r = rig();
    r.run(19.9);
    assert.deepEqual(r.events, []);
    r.run(0.2);
    assert.deepEqual(r.events, ['eye']);
});

test('nothing is counted while a break is shown, and it is not sent twice', () => {
    const r = rig();
    r.run(25);
    assert.deepEqual(r.events, ['eye']);
    assert.equal(r.screen(), 20 * 60);
});

test('movement break replaces an eye break that is close to it', () => {
    const r = rig({ eyeEvery: 24, moveEvery: 50 });
    r.run(24); r.engine.finish(true);
    r.run(24);
    assert.deepEqual(r.events, ['eye', 'move']);
    r.engine.finish(true);
    assert.deepEqual([r.engine.used.eye, r.engine.used.move], [0, 0]);
});

test('walking away counts as a break', () => {
    const r = rig();
    r.run(18);
    r.run(6, { idle: (i) => i });
    r.run(19);
    assert.deepEqual(r.events, []);
});

test('a short pause in typing does not reset the counter', () => {
    const r = rig();
    r.run(18);
    r.run(1.5, { idle: (i) => i });
    r.run(2);
    assert.deepEqual(r.events, ['eye']);
});

test('sleep and a locked screen are not screen time', () => {
    const r = rig();
    r.run(10);
    r.jump(120);
    assert.equal(r.screen(), 600);
    assert.equal(r.engine.used.move, 0);
    r.run(10); r.run(10, { locked: true });
    assert.equal(r.screen(), 1200);
});

test('no break during focus; it comes right after', () => {
    const r = rig();
    r.run(45, { focusing: true });
    assert.deepEqual(r.events, []);
    assert.equal(r.engine.status(r.now()).state, 'focus');
    r.run(0.1);
    assert.equal(r.events.length, 1);
});

test('pause holds breaks and ends by itself', () => {
    const r = rig();
    r.engine.pause(30, r.now());
    r.run(29);
    assert.deepEqual(r.events, []);
    assert.equal(r.engine.status(r.now()).state, 'paused');
    r.run(2);
    assert.deepEqual(r.events, ['eye']);
});

test('snooze brings the same break back after 5 minutes', () => {
    const r = rig();
    r.run(20); r.engine.snooze(5, r.now());
    r.run(4.9);
    assert.equal(r.events.length, 1);
    r.run(0.2);
    assert.equal(r.events.length, 2);
});

test('water has its own counter and works with breaks switched off', () => {
    const r = rig({ breaksOn: false });
    r.run(91);
    assert.deepEqual(r.events, ['water']);
    assert.equal(r.engine.status(r.now()).state, 'off');
});

test('the countdown on screen matches when the break really comes', () => {
    for (const [eyeEvery, moveEvery] of [[20, 50], [20, 22], [30, 25], [0, 50], [20, 0]]) {
        const r = rig({ eyeEvery, moveEvery, waterEvery: 0 });
        r.run(3);
        const { kind, inSeconds } = r.engine.status(r.now());
        r.run((inSeconds - 1) / 60);
        assert.deepEqual(r.events, [], `${eyeEvery}/${moveEvery} came early`);
        r.run(2 / 60);
        assert.deepEqual(r.events, [kind], `${eyeEvery}/${moveEvery}`);
    }
});

test('focus session finishes, and pausing does not lose time', () => {
    const timer = new FocusTimer();
    const ended = [];
    timer.on('ended', (s) => ended.push(s));
    let now = START;
    const run = (min) => { for (let i = 0; i < min * 60; i++) timer.tick(now += 1000); };
    assert.equal(timer.start({ minutes: 25, label: 'Write tests' }, now), true);
    assert.equal(timer.start({ minutes: 25 }, now), false);
    run(10); timer.pause(now); run(30); timer.resume(now);
    assert.equal(timer.status().secondsLeft, 15 * 60);
    run(15);
    assert.equal(ended.length, 1);
    assert.equal(ended[0].completed, true);
    assert.equal(ended[0].minutes, 25);
    assert.equal(timer.status().state, 'idle');
});

test('stopping early saves only the real minutes; sleep is not focus', () => {
    const timer = new FocusTimer();
    let result;
    timer.on('ended', (s) => { result = s; });
    let now = START;
    timer.start({ minutes: 45 }, now);
    for (let i = 0; i < 600; i++) timer.tick(now += 1000);
    timer.tick(now += 3600000);
    timer.stop(now);
    assert.equal(result.completed, false);
    assert.equal(result.minutes, 10);
});

test('reminders fire once at their time and follow weekdays', () => {
    const s = new Scheduler();
    const fired = [];
    s.on('reminder', (r) => fired.push(r.title));
    s.setItems([
        { title: 'Lunch', time: '13:00', repeat: 'daily' },
        { title: 'Weekend', time: '13:00', repeat: 'weekends' },
        { title: 'Stand-up', time: '13:01', repeat: 'weekdays' },
        { title: 'Broken', time: 'soon' },
    ]);
    let now = new Date(2026, 11, 30, 12, 59).getTime(); // Wednesday
    for (let i = 0; i < 300; i++) s.tick(now += 1000);
    assert.deepEqual(fired, ['Lunch', 'Stand-up']);
});

test('a reminder missed during a long sleep is dropped, a fresh one is not', () => {
    const s = new Scheduler();
    const fired = [];
    s.on('reminder', (r) => fired.push(r.title));
    s.setItems([{ title: 'Old', time: '09:00' }, { title: 'Fresh', time: '11:55' }, { title: 'Midnight', time: '23:59' }]);
    s.tick(new Date(2026, 11, 30, 8, 0).getTime());
    s.tick(new Date(2026, 11, 30, 12, 0).getTime());
    assert.deepEqual(fired, ['Fresh']);
    s.tick(new Date(2026, 11, 30, 23, 58).getTime());
    s.tick(new Date(2026, 11, 31, 0, 2).getTime());
    assert.deepEqual(fired, ['Fresh', 'Midnight']);
});

test('coming up shows the next real time, also for weekends', () => {
    const s = new Scheduler();
    s.setItems([{ title: 'Early', time: '07:00' }, { title: 'Sat', time: '10:00', repeat: 'weekends' }, { title: 'Dinner', time: '20:00' }]);
    const list = s.upcoming(new Date(2026, 11, 30, 12, 0).getTime());
    assert.deepEqual(list.map((r) => r.title), ['Dinner', 'Early', 'Sat']);
    assert.equal(new Date(list[2].at).getDay(), 6);
});
