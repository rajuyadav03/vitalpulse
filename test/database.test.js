const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Database = require('better-sqlite3');
const db = require('../services/dbService');
const { dayKey, addDays } = require('../services/dates');

const folders = [];
function folder() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vitalpulse-test-'));
    folders.push(dir);
    return dir;
}
test.afterEach(() => db.close());
test.after(() => folders.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

test('a version 1 database is upgraded, keeps its data and gets a backup', () => {
    const dir = folder();
    const old = new Database(path.join(dir, 'vitalpulse.db'));
    old.exec(`
      CREATE TABLE profile (id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INTEGER, height_cm REAL, weight_kg REAL, goal TEXT, work_type TEXT, wake_time TEXT, sleep_time TEXT, workout_level TEXT, setup_done INTEGER DEFAULT 0, created_at TEXT);
      CREATE TABLE goals (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, date TEXT NOT NULL, completed INTEGER DEFAULT 0, created_at TEXT);
      CREATE TABLE habit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, type TEXT NOT NULL, value REAL NOT NULL DEFAULT 0, logged_at TEXT);
      INSERT INTO profile (id, name, goal, setup_done) VALUES (1, 'Asha', 'lose_weight', 1);
      INSERT INTO goals (text, date, completed) VALUES ('Done one', '2026-03-15', 1), ('Open one', '2026-03-15', 0);
      INSERT INTO habit_logs (date, type, value) VALUES ('2026-03-15', 'water', 3);
    `);
    old.close();

    db.init(dir);
    assert.equal(db.getProfile().name, 'Asha');
    assert.equal(db.getProfile().goal, 'weight_loss');
    assert.equal(db.getDay('2026-03-15').habits.water, 3);
    assert.equal(db.getDay('2026-03-15').goalsDone, 1);
    assert.deepEqual(db.getGoals().map((g) => g.text), ['Open one']);
    assert.ok(fs.existsSync(path.join(dir, 'vitalpulse-backup-v1.db')));

    db.close();
    db.init(dir); // opening again changes nothing
    assert.equal(db.getAllGoals().length, 2);

    db.deleteAllData();
    assert.equal(db.getProfile(), null);
    assert.equal(db.getTargets().water, 8);
    assert.ok(!fs.existsSync(path.join(dir, 'vitalpulse-backup-v1.db')), 'the backup is private data too');
});

test('changing one profile field keeps the others', () => {
    db.init(folder());
    db.saveProfile({ name: 'Asha', age: 30, wake_time: '07:00' });
    db.saveProfile({ age: 31 });
    assert.deepEqual([db.getProfile().name, db.getProfile().age, db.getProfile().wake_time], ['Asha', 31, '07:00']);
});

test('a carried-over goal stays visible and counts on the day it is finished', () => {
    const dir = folder();
    db.init(dir);
    const goal = db.addGoal('Old goal', 'high');
    db.close();
    const raw = new Database(path.join(dir, 'vitalpulse.db'));
    raw.prepare('UPDATE goals SET date = ?').run(addDays(dayKey(), -3));
    raw.close();
    db.init(dir);
    assert.equal(db.getGoals()[0].priority, 'high');
    db.setGoalDone(goal.id, true);
    assert.equal(db.getGoals().length, 1);
    assert.equal(db.getDay().goalsDone, 1);
    assert.equal(db.getDay(addDays(dayKey(), -1)).goalsDone, 0);
    db.setGoalDone(goal.id, false);
    assert.equal(db.getDay().goalsDone, 0);
});

test('habits: undo works and sleep replaces the old value', () => {
    db.init(folder());
    db.addHabit('water'); db.addHabit('water'); db.removeHabit('water'); db.removeHabit('exercise');
    db.setSleep(7); db.setSleep(6.5);
    assert.deepEqual(db.getHabits(), { water: 1, exercise: 0, stretch: 0, sleep: 6.5 });
    db.setSleep(0);
    assert.equal(db.getHabits().sleep, 0);
});

test('screen time, breaks and focus are saved on the right day', () => {
    db.init(folder());
    const at = new Date(2026, 11, 30, 0, 5);
    db.addScreenTime(300, at); db.addScreenTime(500, at); db.addScreenTime(60, new Date(2026, 11, 29, 23, 55));
    db.addBreak('eye', true, at); db.addBreak('move', false, at);
    db.addFocus({ startedAt: at.getTime(), minutes: 25, planned: 25, label: 'Code', completed: true });
    const day = db.getDay('2026-12-30');
    assert.deepEqual(day.screen, [{ slot: 0, seconds: 600 }]);
    assert.deepEqual([day.breaksDone, day.breaksSkipped, day.focusMinutes], [1, 1, 25]);
    assert.equal(db.getDay('2026-12-29').screen[0].slot, 143);
    assert.deepEqual(db.getActiveDays(), ['2026-12-30']);
    assert.equal(db.getDay('2026-01-01').hasData, false);
});

test('settings are saved over the defaults, and the export has no API key', () => {
    db.init(folder());
    assert.equal(db.saveSettings({ eyeEvery: 30, junk: 1 }).eyeEvery, 30);
    assert.equal(db.getSettings().moveEvery, 50);
    db.setValue('apiKey', 'top-secret');
    assert.ok(!JSON.stringify(db.exportAll()).includes('top-secret'));
    db.setValue('apiKey', null);
    assert.equal(db.getValue('apiKey'), null);
});
