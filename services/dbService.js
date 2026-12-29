/**
 * dbService.js — The local SQLite database.
 * One file on this computer. Nothing here talks to the internet.
 */

const fs = require('fs');
const path = require('path');
const { dayKey, addDays } = require('./dates');
const { DEFAULTS, cleanSettings } = require('./settingsRules');
const { calculate } = require('./healthScore');

const HABITS = ['water', 'exercise', 'stretch', 'sleep'];
const DEFAULT_TARGETS = { water: 8, exercise: 1, stretch: 4, sleep: 8 };
const SLOT_SECONDS = 600; // a day is saved as 144 slots of 10 minutes

let db = null;
let backupPath = null;

/** Open the database, creating or upgrading it when needed. */
function init(folder) {
    const Database = require('better-sqlite3');
    db = new Database(path.join(folder, 'vitalpulse.db'));
    db.pragma('journal_mode = WAL');
    backupPath = path.join(folder, 'vitalpulse-backup-v1.db');

    const version = db.pragma('user_version', { simple: true });
    const isOld = version < 2 && db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'profile'").get();
    if (isOld) {
        // Keep a copy of the version 1 data before changing anything.
        if (!fs.existsSync(backupPath)) db.prepare('VACUUM INTO ?').run(backupPath);
    }
    db.transaction(() => upgrade(version))();
}

function close() {
    if (db) db.close();
    db = null;
}

function upgrade(version) {
    db.exec(`
    CREATE TABLE IF NOT EXISTS profile (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INTEGER, height_cm REAL, weight_kg REAL,
      goal TEXT, work_type TEXT, wake_time TEXT, sleep_time TEXT, workout_level TEXT,
      setup_done INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS routine (
      id INTEGER PRIMARY KEY, data TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, date TEXT NOT NULL,
      completed INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS habit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, type TEXT NOT NULL,
      value REAL NOT NULL DEFAULT 0, logged_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS custom_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT,
      repeat TEXT NOT NULL DEFAULT 'daily', type TEXT NOT NULL DEFAULT 'popup', notes TEXT,
      active INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS checkin_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, reminder_type TEXT NOT NULL, reminder_name TEXT,
      response TEXT NOT NULL, logged_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS habit_targets (
      id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT UNIQUE NOT NULL, target REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS screen_time (
      date TEXT NOT NULL, slot INTEGER NOT NULL, seconds REAL NOT NULL, PRIMARY KEY (date, slot)
    );
    CREATE TABLE IF NOT EXISTS breaks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, minute INTEGER NOT NULL,
      kind TEXT NOT NULL, done INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS focus_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, start_minute INTEGER NOT NULL,
      minutes INTEGER NOT NULL, planned INTEGER NOT NULL, label TEXT, completed INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS checkins (
      date TEXT PRIMARY KEY, mood INTEGER, hurts TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS habit_logs_date ON habit_logs (date);
    CREATE INDEX IF NOT EXISTS breaks_date ON breaks (date);
    CREATE INDEX IF NOT EXISTS focus_date ON focus_sessions (date);
    `);
    addDefaultTargets();

    if (version < 2) {
        const columns = db.pragma('table_info(goals)').map((c) => c.name);
        if (!columns.includes('priority')) db.exec("ALTER TABLE goals ADD COLUMN priority TEXT DEFAULT 'med'");
        if (!columns.includes('completed_on')) {
            db.exec('ALTER TABLE goals ADD COLUMN completed_on TEXT');
            db.exec('UPDATE goals SET completed_on = date WHERE completed = 1');
        }
        // The version 1 Settings page saved different words than the setup wizard.
        const words = { maintain: 'stay_healthy', lose_weight: 'weight_loss', build_muscle: 'gain', improve_focus: 'focus' };
        for (const [old, now] of Object.entries(words)) db.prepare('UPDATE profile SET goal = ? WHERE goal = ?').run(now, old);
        db.pragma('user_version = 2');
    }
}

function addDefaultTargets() {
    const add = db.prepare('INSERT OR IGNORE INTO habit_targets (type, target) VALUES (?, ?)');
    for (const [type, target] of Object.entries(DEFAULT_TARGETS)) add.run(type, target);
}

/* ─────────── Settings ─────────── */

function getValue(key) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (!row) return null;
    try { return JSON.parse(row.value); } catch { return null; }
}

function setValue(key, value) {
    if (value === null) db.prepare('DELETE FROM settings WHERE key = ?').run(key);
    else db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
}

const getSettings = () => ({ ...DEFAULTS, ...(getValue('settings') || {}) });

function saveSettings(patch) {
    const next = { ...getSettings(), ...cleanSettings(patch) };
    setValue('settings', next);
    return next;
}

/* ─────────── Profile and plan ─────────── */

const getProfile = () => db.prepare('SELECT * FROM profile WHERE id = 1').get() || null;

/** Change some profile fields and keep the rest. */
function saveProfile(patch) {
    const fields = ['name', 'age', 'height_cm', 'weight_kg', 'goal', 'work_type', 'wake_time', 'sleep_time', 'workout_level', 'setup_done'];
    const next = { name: '', setup_done: 1, ...(getProfile() || {}) };
    for (const field of fields) if (patch[field] !== undefined) next[field] = patch[field];
    const row = Object.fromEntries(fields.map((field) => [field, next[field] ?? null]));
    db.prepare(`
      INSERT INTO profile (id, ${fields.join(', ')}) VALUES (1, ${fields.map((f) => `@${f}`).join(', ')})
      ON CONFLICT (id) DO UPDATE SET ${fields.map((f) => `${f} = excluded.${f}`).join(', ')}
    `).run(row);
    return getProfile();
}

function getRoutine() {
    const row = db.prepare('SELECT data FROM routine ORDER BY id DESC LIMIT 1').get();
    if (!row) return null;
    try { return JSON.parse(row.data); } catch { return null; }
}

function saveRoutine(plan) {
    db.transaction(() => {
        db.prepare('DELETE FROM routine').run();
        db.prepare('INSERT INTO routine (data) VALUES (?)').run(JSON.stringify(plan));
    })();
    return plan;
}

/* ─────────── Goals ─────────── */

/** Open goals from any day, plus everything finished on this day. */
function getGoals(day = dayKey()) {
    return db.prepare(`
      SELECT * FROM goals WHERE (completed = 0 AND date <= @day) OR completed_on = @day
      ORDER BY completed, CASE priority WHEN 'high' THEN 0 WHEN 'low' THEN 2 ELSE 1 END, id
    `).all({ day });
}

function addGoal(text, priority = 'med', day = dayKey()) {
    const info = db.prepare('INSERT INTO goals (text, date, completed, priority) VALUES (?, ?, 0, ?)').run(text, day, priority);
    return db.prepare('SELECT * FROM goals WHERE id = ?').get(info.lastInsertRowid);
}

function setGoalDone(id, done) {
    db.prepare('UPDATE goals SET completed = ?, completed_on = ? WHERE id = ?').run(done ? 1 : 0, done ? dayKey() : null, id);
}

/** Goals that were already written down for a later day. */
const getLaterGoals = (day = dayKey()) => db.prepare('SELECT * FROM goals WHERE completed = 0 AND date > ? ORDER BY date, id').all(day);

const deleteGoal = (id) => db.prepare('DELETE FROM goals WHERE id = ?').run(id);
const getAllGoals = () => db.prepare('SELECT * FROM goals ORDER BY date DESC, id DESC').all();

function goalStats(day) {
    return db.prepare(`
      SELECT COUNT(*) AS total, COALESCE(SUM(completed_on = @day), 0) AS completed FROM goals
      WHERE date <= @day AND (completed_on IS NULL OR completed_on >= @day)
    `).get({ day });
}

/* ─────────── Habits ─────────── */

function getHabits(day = dayKey()) {
    const result = { water: 0, exercise: 0, stretch: 0, sleep: 0 };
    for (const row of db.prepare('SELECT type, SUM(value) AS total FROM habit_logs WHERE date = ? GROUP BY type').all(day)) {
        if (row.type in result) result[row.type] = row.total;
    }
    return result;
}

function addHabit(type, value = 1) {
    db.prepare('INSERT INTO habit_logs (date, type, value) VALUES (?, ?, ?)').run(dayKey(), type, value);
}

/** Take one back, for a wrong click. */
function removeHabit(type) {
    const last = db.prepare('SELECT id, value FROM habit_logs WHERE date = ? AND type = ? ORDER BY id DESC LIMIT 1').get(dayKey(), type);
    if (!last) return;
    if (last.value > 1) db.prepare('UPDATE habit_logs SET value = value - 1 WHERE id = ?').run(last.id);
    else db.prepare('DELETE FROM habit_logs WHERE id = ?').run(last.id);
}

/** Sleep is one number for the night, so a new value replaces the old one. */
function setSleep(hours) {
    db.transaction(() => {
        db.prepare("DELETE FROM habit_logs WHERE date = ? AND type = 'sleep'").run(dayKey());
        if (hours > 0) addHabit('sleep', hours);
    })();
}

function getTargets() {
    return Object.fromEntries(db.prepare('SELECT type, target FROM habit_targets').all().map((row) => [row.type, row.target]));
}

const setTarget = (type, target) => db.prepare('UPDATE habit_targets SET target = ? WHERE type = ?').run(target, type);
const getAllHabitLogs = () => db.prepare('SELECT * FROM habit_logs ORDER BY id DESC').all();

/* ─────────── Reminders ─────────── */

const getReminders = () => db.prepare('SELECT * FROM custom_reminders ORDER BY start_time, id').all();

function saveReminder({ id, name, start_time, repeat, notes, active }) {
    const row = { id, name, start_time, repeat, notes: notes || null, active: active ? 1 : 0 };
    if (id) db.prepare('UPDATE custom_reminders SET name = @name, start_time = @start_time, repeat = @repeat, notes = @notes, active = @active WHERE id = @id').run(row);
    else db.prepare("INSERT INTO custom_reminders (name, start_time, repeat, type, notes, active) VALUES (@name, @start_time, @repeat, 'popup', @notes, @active)").run(row);
}

const deleteReminder = (id) => db.prepare('DELETE FROM custom_reminders WHERE id = ?').run(id);
const logCheckin = (type, name, response) => db.prepare('INSERT INTO checkin_logs (reminder_type, reminder_name, response) VALUES (?, ?, ?)').run(type, name || null, response);

/* ─────────── How the day felt ─────────── */

/** Mood is 1 (bad) to 5 (great). `hurts` is a list of areas. Only the parts you give are changed. */
function saveCheckin({ mood, hurts }, day = dayKey()) {
    db.prepare(`
      INSERT INTO checkins (date, mood, hurts) VALUES (@day, @mood, COALESCE(@hurts, '[]'))
      ON CONFLICT (date) DO UPDATE SET mood = COALESCE(@mood, mood), hurts = COALESCE(@hurts, hurts)
    `).run({ day, mood: mood ?? null, hurts: hurts ? JSON.stringify(hurts) : null });
}

function getCheckin(day = dayKey()) {
    const row = db.prepare('SELECT mood, hurts FROM checkins WHERE date = ?').get(day);
    return { mood: row?.mood ?? null, hurts: row ? JSON.parse(row.hurts) : [], answered: Boolean(row) };
}

/* ─────────── Screen time, breaks and focus ─────────── */

const minuteOf = (date) => date.getHours() * 60 + date.getMinutes();

function addScreenTime(seconds, at) {
    db.prepare(`
      INSERT INTO screen_time (date, slot, seconds) VALUES (@date, @slot, @seconds)
      ON CONFLICT (date, slot) DO UPDATE SET seconds = MIN(${SLOT_SECONDS}, seconds + excluded.seconds)
    `).run({ date: dayKey(at), slot: Math.floor(minuteOf(at) / 10), seconds: Math.min(SLOT_SECONDS, seconds) });
}

function addBreak(kind, done, at = new Date()) {
    db.prepare('INSERT INTO breaks (date, minute, kind, done) VALUES (?, ?, ?, ?)').run(dayKey(at), minuteOf(at), kind, done ? 1 : 0);
}

function addFocus({ startedAt, minutes, planned, label, completed }) {
    const at = new Date(startedAt);
    db.prepare('INSERT INTO focus_sessions (date, start_minute, minutes, planned, label, completed) VALUES (?, ?, ?, ?, ?, ?)')
        .run(dayKey(at), minuteOf(at), minutes, planned, label || null, completed ? 1 : 0);
}

/* ─────────── Days ─────────── */

/** Everything about one day. */
function getDay(day = dayKey()) {
    const habits = getHabits(day);
    const goals = goalStats(day);
    const screen = db.prepare('SELECT slot, seconds FROM screen_time WHERE date = ? ORDER BY slot').all(day);
    const breaks = db.prepare('SELECT minute, kind, done FROM breaks WHERE date = ? ORDER BY minute, id').all(day);
    const focus = db.prepare('SELECT start_minute, minutes, planned, label, completed FROM focus_sessions WHERE date = ? ORDER BY start_minute, id').all(day);
    const score = calculate(habits, getTargets(), goals);
    const { mood, hurts, answered } = getCheckin(day);
    return {
        day,
        habits,
        score: score.total,
        scoreMessage: score.message,
        scoreParts: score.parts,
        mood,
        hurts,
        goalsDone: goals.completed,
        screen,
        screenSeconds: Math.round(screen.reduce((sum, s) => sum + s.seconds, 0)),
        breaks,
        breaksDone: breaks.filter((b) => b.done).length,
        breaksSkipped: breaks.filter((b) => !b.done).length,
        focus,
        focusMinutes: focus.reduce((sum, f) => sum + f.minutes, 0),
        hasData: Boolean(answered || HABITS.some((h) => habits[h] > 0) || goals.completed || screen.length || breaks.length || focus.length),
    };
}

function getDays(first, count) {
    return Array.from({ length: count }, (_, i) => getDay(addDays(first, i)));
}

/** Days when the user did something, for the streak. Screen time alone does not count. */
function getActiveDays() {
    return db.prepare(`
      SELECT date FROM habit_logs WHERE value > 0 UNION SELECT completed_on FROM goals WHERE completed_on IS NOT NULL
      UNION SELECT date FROM breaks WHERE done = 1 UNION SELECT date FROM focus_sessions UNION SELECT date FROM checkins
    `).all().map((row) => row.date);
}

/* ─────────── Export and delete ─────────── */

function exportAll() {
    const all = (table) => db.prepare(`SELECT * FROM ${table}`).all();
    return {
        exportedAt: new Date().toISOString(),
        profile: getProfile(),
        settings: getSettings(), // the API key is stored apart and is never exported
        plan: getRoutine(),
        targets: getTargets(),
        goals: getAllGoals(),
        habitLogs: getAllHabitLogs(),
        reminders: getReminders(),
        reminderAnswers: all('checkin_logs'),
        screenTime: all('screen_time'),
        breaks: all('breaks'),
        focusSessions: all('focus_sessions'),
        dayAnswers: db.prepare('SELECT date, mood, hurts FROM checkins ORDER BY date').all().map((row) => ({ ...row, hurts: JSON.parse(row.hurts) })),
    };
}

function deleteAllData() {
    db.transaction(() => {
        for (const table of ['profile', 'routine', 'goals', 'habit_logs', 'custom_reminders', 'checkin_logs', 'habit_targets', 'settings', 'screen_time', 'breaks', 'focus_sessions', 'checkins']) {
            db.prepare(`DELETE FROM ${table}`).run();
        }
        addDefaultTargets();
    })();
    db.exec('VACUUM');
    db.pragma('wal_checkpoint(TRUNCATE)');
    fs.rmSync(backupPath, { force: true });
}

module.exports = {
    HABITS, init, close,
    getValue, setValue, getSettings, saveSettings,
    getProfile, saveProfile, getRoutine, saveRoutine,
    getGoals, getLaterGoals, addGoal, setGoalDone, deleteGoal, getAllGoals,
    getHabits, addHabit, removeHabit, setSleep, getTargets, setTarget, getAllHabitLogs,
    getReminders, saveReminder, deleteReminder, logCheckin,
    saveCheckin, getCheckin,
    addScreenTime, addBreak, addFocus,
    getDay, getDays, getActiveDays,
    exportAll, deleteAllData,
};
