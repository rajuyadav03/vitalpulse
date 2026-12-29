/**
 * ipc.js — Everything the pages may ask the main process to do.
 * Each value from a page is checked here before it is used.
 */

const { app, ipcMain, dialog, shell, BrowserWindow, clipboard, ClipboardItem } = require('electron');
const fs = require('fs');
const { isTime, dayKey, addDays } = require('../services/dates');
const { cleanPlan } = require('../services/plan');
const { toCsv } = require('../services/csv');
const { quickSetup } = require('../services/quickSetup');
const { cleanSettings } = require('../services/settingsRules');
const { isOwnPage } = require('./windows');

const text = (value, max) => {
    const clean = typeof value === 'string' ? value.trim().slice(0, max) : '';
    if (!clean) throw new Error('Please write something first.');
    return clean;
};
const oneOf = (value, list) => {
    if (!list.includes(value)) throw new Error('Unknown value');
    return value;
};
const id = (value) => {
    if (!Number.isInteger(value) || value < 1) throw new Error('Unknown item');
    return value;
};
const number = (value, min, max) => {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new Error('Please enter a number.');
    return Math.min(max, Math.max(min, n));
};

const PROFILE = {
    name: (v) => (typeof v === 'string' ? v.trim().slice(0, 60) : ''),
    age: (v) => (v === '' || v === null ? null : Math.round(number(v, 5, 120))),
    height_cm: (v) => (v === '' || v === null ? null : number(v, 50, 260)),
    weight_kg: (v) => (v === '' || v === null ? null : number(v, 15, 400)),
    goal: (v) => oneOf(v, ['stay_healthy', 'weight_loss', 'gain', 'focus']),
    work_type: (v) => oneOf(v, ['desk', 'student', 'active', 'freelancer']),
    workout_level: (v) => oneOf(v, ['beginner', 'intermediate', 'advanced', 'athlete']),
    wake_time: (v) => (isTime(v) ? v : undefined),
    sleep_time: (v) => (isTime(v) ? v : undefined),
};
const HURTS = ['eyes', 'head', 'neck', 'shoulders', 'back', 'wrists'];
const areasOf = (value) => cleanSettings({ areas: value }).areas || [];

const MAX_PICTURE = 16 * 1024 * 1024;
const PNG = 'data:image/png;base64,';
/** A picture made by the page itself. Anything else is refused. */
const picture = (value) => {
    if (typeof value !== 'string' || value.length > MAX_PICTURE || !value.startsWith(PNG)) throw new Error('The picture could not be made.');
    return Buffer.from(value.slice(PNG.length), 'base64');
};
const TARGET_LIMITS = { water: [1, 30], exercise: [1, 5], stretch: [1, 30], sleep: [4, 12] };

function registerIpc(core, { quitting, open }) {
    const { db } = core;

    /** For requests that need to know which window they came from. */
    const handleWindow = (name, work) => {
        ipcMain.handle(name, (event, ...args) => {
            if (!event.senderFrame || !isOwnPage(event.senderFrame.url)) throw new Error('Blocked');
            return work(BrowserWindow.fromWebContents(event.sender), ...args);
        });
    };
    const handle = (name, work) => handleWindow(name, (_win, ...args) => work(...args));
    /** Do something that changes saved data, then refresh the page. */
    const change = (name, work) => handle(name, (...args) => { work(...args); core.changed(); });

    /* App window */
    handle('app:info', () => ({
        version: app.getVersion(),
        platform: process.platform,
        dataPath: app.getPath('userData'),
        // Show times the way this computer does: 7:30 PM or 19:30.
        hour12: Boolean(new Intl.DateTimeFormat(app.getSystemLocale() || 'en-GB', { hour: 'numeric' }).resolvedOptions().hour12),
    }));
    handleWindow('app:minimize', (win) => win.minimize());
    handleWindow('app:maximize', (win) => (win.isMaximized() ? win.unmaximize() : win.maximize()));
    handleWindow('app:hide', (win) => win.close());
    handle('app:quit', () => quitting());
    handle('app:open', () => open());
    handle('app:checkUpdate', () => core.updates.check(true));
    handle('app:openUpdate', () => core.updates.open());

    /* Profile and settings */
    const saveProfile = (patch) => {
        const clean = {};
        for (const [key, check] of Object.entries(PROFILE)) {
            if (patch?.[key] !== undefined) clean[key] = check(patch[key]);
        }
        db.saveProfile(clean);
    };
    handle('profile:get', () => db.getProfile());
    change('profile:save', saveProfile);
    handle('setup:preview', (areas) => quickSetup(areasOf(areas)).promises);
    handle('setup:finish', (areas, startAtLogin) => {
        saveProfile({ wake_time: '07:00', sleep_time: '23:00', work_type: 'desk', goal: 'stay_healthy', workout_level: 'beginner' });
        core.finishSetup({ ...quickSetup(areasOf(areas)).settings, startAtLogin: startAtLogin === true });
    });
    handle('settings:get', async () => ({ ...core.getSettings(), hasKey: await core.hasApiKey() }));
    handle('settings:save', (patch) => core.saveSettings(patch));
    handle('settings:setKey', (key) => core.setApiKey(typeof key === 'string' ? key.trim().slice(0, 200) : ''));

    /* Today */
    handle('today:get', () => core.getToday());
    handle('live:get', () => core.live());
    change('habits:add', (type) => db.addHabit(oneOf(type, ['water', 'exercise', 'stretch'])));
    change('habits:remove', (type) => db.removeHabit(oneOf(type, ['water', 'exercise', 'stretch'])));
    change('habits:sleep', (hours) => db.setSleep(number(hours, 0, 16)));
    change('habits:target', (type, value) => db.setTarget(oneOf(type, db.HABITS), number(value, ...TARGET_LIMITS[type])));
    change('goals:add', (goal, priority) => db.addGoal(text(goal, 200), oneOf(priority, ['high', 'med', 'low'])));
    change('goals:tomorrow', (goal) => db.addGoal(text(goal, 200), 'high', addDays(dayKey(), 1)));
    change('goals:done', (goal, done) => db.setGoalDone(id(goal), done === true));
    change('goals:delete', (goal) => db.deleteGoal(id(goal)));

    change('checkin:save', (answer) => db.saveCheckin({
        mood: answer?.mood === undefined ? undefined : Math.round(number(answer.mood, 1, 5)),
        hurts: Array.isArray(answer?.hurts) ? HURTS.filter((area) => answer.hurts.includes(area)) : undefined,
    }));

    /* Breaks and focus */
    change('breaks:take', (kind) => core.takeBreak(oneOf(kind, ['eye', 'move', 'breathe'])));
    change('breaks:pause', (minutes) => core.engine.pause(minutes ? number(minutes, 1, 1440) : 0, Date.now()));
    change('breaks:resume', () => core.engine.resume());
    change('focus:start', (minutes, label) => core.focus.start({
        minutes: Math.round(number(minutes, 5, 180)),
        label: typeof label === 'string' ? label.trim().slice(0, 120) : '',
    }, Date.now()));
    change('focus:pause', () => core.focus.pause(Date.now()));
    change('focus:resume', () => core.focus.resume(Date.now()));
    change('focus:stop', () => core.focus.stop(Date.now()));

    /* Plan and reminders */
    handle('plan:get', () => ({ plan: core.getPlan(), reminders: db.getReminders(), facts: core.planFacts() }));
    handle('plan:save', (plan) => {
        const clean = cleanPlan(plan, { wake: db.getProfile()?.wake_time });
        if (!clean) throw new Error('Keep at least one item in the plan.');
        core.savePlan(clean);
    });
    handle('plan:make', async (useAi) => {
        if (useAi !== true) {
            core.savePlan(core.makeDefaultPlan());
            return { ok: true };
        }
        // When the AI fails, the plan you have now stays as it is.
        const answer = await core.makeAiPlan();
        if (answer.ok) core.savePlan(answer.result);
        return { ok: answer.ok, error: answer.error };
    });
    handle('reminders:save', (reminder) => {
        if (!isTime(reminder?.start_time)) throw new Error('Choose a time.');
        db.saveReminder({
            id: reminder.id ? id(reminder.id) : undefined,
            name: text(reminder.name, 80),
            start_time: reminder.start_time,
            repeat: oneOf(reminder.repeat, ['daily', 'weekdays', 'weekends']),
            notes: typeof reminder.notes === 'string' ? reminder.notes.trim().slice(0, 240) : '',
            active: Boolean(reminder.active),
        });
        core.remindersChanged();
    });
    handle('reminders:delete', (reminder) => {
        db.deleteReminder(id(reminder));
        core.remindersChanged();
    });

    /* Insights */
    const week = (offset) => Math.round(number(offset, -11, 0));
    handle('insights:get', (offset) => core.getInsights(week(offset)));
    handle('insights:review', (offset) => core.reviewWithAi(week(offset)));
    handle('insights:copy', (summary) => clipboard.writeText(text(summary, 2000)));
    handle('insights:copyPicture', (image) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([picture(image)], { type: 'image/png' }) })]));
    handleWindow('insights:savePicture', (win, image) => save(win, 'my-week.png', 'png', () => picture(image)));

    /* Your data */
    const save = async (win, name, extension, content) => {
        const { canceled, filePath } = await dialog.showSaveDialog(win, { defaultPath: name, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] });
        if (canceled) return null;
        fs.writeFileSync(filePath, content());
        return filePath;
    };
    handleWindow('data:export', (win, type) => {
        if (type === 'habits') return save(win, 'vitalpulse-habits.csv', 'csv', () => toCsv(db.getAllHabitLogs(), ['date', 'type', 'value', 'logged_at']));
        if (type === 'goals') return save(win, 'vitalpulse-goals.csv', 'csv', () => toCsv(db.getAllGoals(), ['text', 'priority', 'date', 'completed', 'completed_on']));
        return save(win, 'vitalpulse-data.json', 'json', () => JSON.stringify(db.exportAll(), null, 2));
    });
    handle('data:openFolder', () => shell.openPath(app.getPath('userData')));
    handle('data:deleteAll', (word) => {
        if (word !== 'DELETE') throw new Error('Type DELETE to confirm.');
        core.deleteEverything();
    });

    /* Corner card and break screen */
    handleWindow('overlay:get', (win) => core.overlay(win));
    handleWindow('overlay:act', (win, card, action) => core.overlayAct(win, card, oneOf(action, ['done', 'start', 'snooze', 'skip', 'stay'])));
}

module.exports = { registerIpc };
