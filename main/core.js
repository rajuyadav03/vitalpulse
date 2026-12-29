/**
 * core.js — Connects the services with the windows.
 * One clock ticks every second and drives breaks, focus and reminders.
 */

const { app, nativeTheme, powerMonitor, safeStorage, net } = require('electron');
const db = require('../services/dbService');
const BreakEngine = require('../services/breakEngine');
const FocusTimer = require('../services/focusTimer');
const Scheduler = require('../services/scheduler');
const Notices = require('./notices');
const ai = require('../services/aiService');
const { readPlan, defaultPlan } = require('../services/plan');
const { dayKey, addDays, weekStart } = require('../services/dates');
const insights = require('../services/insights');
const windows = require('./windows');

const EXERCISES = ['reach', 'neck', 'shoulders', 'wrists', 'side'];
const SAVE_EVERY = 30000;

const canStartAtLogin = () => app.isPackaged && process.platform !== 'linux';

function createCore({ onChange }) {
    let settings = db.getSettings();
    let mainWindow = null;
    let noticeWindow = null;
    let breakWindow = null;
    let locked = false;
    let currentBreak = null;
    let lastExercise = -1;
    let unsaved = null;       // screen time not written yet: { at, seconds }
    let lastSave = Date.now();
    let sessionKey = null;    // used only when the system cannot encrypt the key
    let clock = null;

    const engine = new BreakEngine(settings);
    const focus = new FocusTimer();
    const scheduler = new Scheduler();

    /* ─────────── Windows ─────────── */

    const isDark = () => nativeTheme.shouldUseDarkColors;
    const send = (win, channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };

    function closeWindow(win) {
        if (win && !win.isDestroyed()) win.destroy();
    }

    const notices = new Notices({
        show() {
            if (noticeWindow && !noticeWindow.isDestroyed()) send(noticeWindow, 'overlay', notices.visible());
            else noticeWindow = windows.createNoticeWindow({ dark: isDark() });
        },
        hide() {
            closeWindow(noticeWindow);
            noticeWindow = null;
        },
    });

    /** Tell the app window that saved data changed. */
    function changed() {
        send(mainWindow, 'changed');
        onChange();
    }

    /* ─────────── Breaks ─────────── */

    engine.on('due', (kind) => {
        notices.push({
            type: 'breakSoon',
            kind,
            title: kind === 'eye' ? 'Rest your eyes' : 'Time to move',
            body: kind === 'eye' ? `Look far away for ${settings.eyeSeconds} seconds` : 'Stand up for a short stretch',
            seconds: 12,
            urgent: true,
            onAction(action) {
                if (action === 'snooze') { engine.snooze(5, Date.now()); changed(); }
                else if (action === 'skip') endBreak(false);
                else startBreak(kind);
            },
        });
    });

    function startBreak(kind) {
        const seconds = kind === 'eye' ? settings.eyeSeconds : settings.moveSeconds;
        lastExercise = (lastExercise + 1) % EXERCISES.length;
        const steps = kind === 'eye' ? [] : [0, 1, 2].map((i) => EXERCISES[(lastExercise + i) % EXERCISES.length]);
        currentBreak = { type: 'break', kind, seconds, steps, sound: settings.sound, endsAt: Date.now() + seconds * 1000 };
        if (settings.breakStyle === 'card') {
            notices.push({ ...currentBreak, seconds: 0, total: seconds, urgent: true, onAction: () => endBreak(false) });
        } else {
            breakWindow = windows.createBreakWindow();
            breakWindow.on('closed', () => { breakWindow = null; });
        }
    }

    function endBreak(done) {
        const kind = engine.finish(done);
        const shown = currentBreak;
        currentBreak = null;
        if (kind) {
            db.addBreak(kind, done);
            if (done && kind === 'move') db.addHabit('stretch');
        }
        closeWindow(breakWindow);
        if (shown && notices.current?.type === 'break') notices.act(notices.current.id, 'ended');
        changed();
    }

    function takeBreak(kind) {
        if (!engine.begin(kind, true)) return;
        startBreak(kind);
        changed();
    }

    engine.on('water', () => {
        notices.push({
            type: 'water',
            title: 'Drink some water',
            body: 'One glass is enough',
            seconds: 40,
            onAction(action) {
                if (action === 'done') { db.addHabit('water'); changed(); }
                if (action === 'snooze') engine.used.water = Math.max(0, engine.limit('water') - 15 * 60);
            },
        });
    });

    /* ─────────── Screen time ─────────── */

    engine.on('screen', (seconds, now) => {
        const slot = Math.floor(now / 600000);
        if (unsaved && unsaved.slot !== slot) saveScreenTime();
        if (!unsaved) unsaved = { slot, at: new Date(now), seconds: 0 };
        unsaved.seconds += seconds;
    });

    function saveScreenTime() {
        lastSave = Date.now();
        if (!unsaved) return;
        db.addScreenTime(unsaved.seconds, unsaved.at);
        unsaved = null;
    }

    /* ─────────── Focus ─────────── */

    focus.on('ended', (session) => {
        if (session.minutes >= 1) db.addFocus(session);
        if (session.completed) {
            engine.snooze(5, Date.now());
            notices.push({
                type: 'focusDone',
                title: 'Focus session done',
                body: `${session.minutes} minutes${session.label ? ` on ${session.label}` : ''}`,
                seconds: 30,
                sound: settings.sound,
                urgent: true,
                onAction(action) { if (action === 'start') takeBreak('move'); },
            });
        }
        changed();
    });

    /* ─────────── Plan and reminders ─────────── */

    const getPlan = () => readPlan(db.getRoutine(), db.getProfile()?.wake_time);

    function loadReminders() {
        const own = db.getReminders().filter((r) => r.active).map((r) => ({
            title: r.name, detail: r.notes || '', time: r.start_time, repeat: r.repeat, type: 'own',
        }));
        const plan = settings.planReminders ? getPlan() : null;
        const planned = plan ? plan.items.filter((i) => i.remind).map((i) => ({ ...i, repeat: 'daily' })) : [];
        scheduler.setItems([...own, ...planned]);
    }

    scheduler.on('reminder', (item) => {
        notices.push({
            type: 'reminder',
            kind: item.type,
            title: item.title,
            body: item.detail,
            seconds: 45,
            onAction(action) {
                if (action === 'snooze') {
                    setTimeout(() => scheduler.emit('reminder', item), 10 * 60000);
                    return;
                }
                db.logCheckin(item.type, item.title, { done: 'yes', skip: 'no' }[action] || 'missed');
                if (action === 'done' && item.type === 'workout') db.addHabit('exercise');
                changed();
            },
        });
    });

    /* ─────────── Clock ─────────── */

    function idleSeconds() {
        const fake = process.env.VITALPULSE_FAKE_IDLE;
        return fake !== undefined && !app.isPackaged ? Number(fake) : powerMonitor.getSystemIdleTime();
    }

    function tick() {
        const now = Date.now();
        engine.tick(now, idleSeconds(), { focusing: focus.isRunning(), locked });
        focus.tick(now);
        scheduler.tick(now);
        notices.hold(engine.awayFor > 0 || engine.isPaused(now));
        if (currentBreak) {
            const left = currentBreak.endsAt - now;
            // Much more time left than the break is long means the computer's clock was changed.
            if (left <= 0 || left > (currentBreak.seconds + 5) * 1000) endBreak(true);
        }
        if (now - lastSave > SAVE_EVERY) saveScreenTime();
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) send(mainWindow, 'live', live());
    }

    function live() {
        const now = Date.now();
        return { day: dayKey(), breaks: engine.status(now), focus: focus.status(), upcoming: scheduler.upcoming(now, 4) };
    }

    /* ─────────── AI ─────────── */

    function getApiKey() {
        if (sessionKey) return sessionKey;
        const saved = db.getValue('apiKey');
        if (saved && safeStorage.isEncryptionAvailable()) {
            try { return safeStorage.decryptString(Buffer.from(saved, 'base64')); } catch { /* saved on another computer */ }
        }
        return process.env.GEMINI_API_KEY || '';
    }

    function setApiKey(key) {
        sessionKey = null;
        if (!key) db.setValue('apiKey', null);
        else if (safeStorage.isEncryptionAvailable()) db.setValue('apiKey', safeStorage.encryptString(key).toString('base64'));
        else sessionKey = key;
        return { saved: !sessionKey };
    }

    async function askAi(work) {
        const key = getApiKey();
        if (!key) return { ok: false, error: 'Add your Gemini key in Settings first.' };
        try {
            return { ok: true, result: await work({ key, model: settings.aiModel, fetch: (url, options) => net.fetch(url, options) }) };
        } catch (err) {
            return { ok: false, error: err instanceof ai.AiError ? err.message : 'The AI request did not work. Try again.' };
        }
    }

    /* ─────────── What the pages can ask for ─────────── */

    function applySettings() {
        engine.updateSettings(settings);
        nativeTheme.themeSource = settings.theme;
        if (canStartAtLogin()) {
            app.setLoginItemSettings({
                openAtLogin: settings.startAtLogin,
                path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
                args: ['--hidden'],
            });
        }
        loadReminders();
    }

    function getInsights(offset) {
        saveScreenTime();
        const today = dayKey();
        const first = addDays(weekStart(today), offset * 7);
        const days = db.getDays(first, 7).map((d) => ({ ...d, future: d.day > today }));
        const before = db.getDays(addDays(first, -7), 7);
        const targets = db.getTargets();
        const saved = db.getValue('aiReview');
        return {
            first,
            days,
            targets,
            totals: insights.weekTotals(days),
            previous: insights.weekTotals(before),
            review: insights.writeReview(days, before, targets),
            aiReview: saved && saved.week === first ? saved.review : null,
            history: db.getDays(addDays(weekStart(today), -77), 84).map(({ day, score, hasData }) => ({ day, score, hasData, future: day > today })),
            streak: insights.streak(db.getActiveDays(), today),
        };
    }

    return {
        db,
        focus,
        engine,
        notices,
        live,
        getPlan,
        getInsights,
        takeBreak,
        endBreak,
        changed,
        setApiKey,
        canStartAtLogin,

        start(win, { hidden }) {
            mainWindow = win;
            applySettings();
            clock = setInterval(tick, 1000);
            powerMonitor.on('lock-screen', () => { locked = true; });
            powerMonitor.on('unlock-screen', () => { locked = false; });
            powerMonitor.on('suspend', saveScreenTime);
            if (!hidden) tick();
        },

        stop() {
            clearInterval(clock);
            if (focus.session) focus.stop(Date.now());
            saveScreenTime();
            notices.clear();
            closeWindow(breakWindow);
        },

        getSettings: () => ({ ...settings, hasKey: Boolean(getApiKey()), canStartAtLogin: canStartAtLogin() }),
        saveSettings(patch) {
            settings = db.saveSettings(patch);
            applySettings();
            changed();
        },

        getToday() {
            saveScreenTime();
            return {
                ...db.getDay(),
                targets: db.getTargets(),
                goals: db.getGoals(),
                streak: insights.streak(db.getActiveDays(), dayKey()),
                wake: db.getProfile()?.wake_time || '07:00',
                sleep: db.getProfile()?.sleep_time || '23:00',
            };
        },

        savePlan(plan) {
            db.saveRoutine(plan);
            loadReminders();
            changed();
        },
        remindersChanged() {
            loadReminders();
            changed();
        },
        makeDefaultPlan: () => defaultPlan(db.getProfile() || {}),
        makeAiPlan: () => askAi((options) => ai.generatePlan(db.getProfile() || {}, options)),
        planFacts: () => ai.planFacts(db.getProfile() || {}),

        async reviewWithAi(offset) {
            const { first, totals, previous } = getInsights(offset);
            const answer = await askAi((options) => ai.reviewWeek({ thisWeek: totals, previousWeek: previous }, options));
            if (answer.ok) db.setValue('aiReview', { week: first, review: answer.result });
            return answer;
        },

        overlay(win) {
            if (win === breakWindow) return currentBreak;
            if (win === noticeWindow) return notices.visible();
            return null;
        },
        overlayAct(win, id, action) {
            if (win === breakWindow) endBreak(false);
            else if (win === noticeWindow) notices.act(id, action);
        },

        deleteEverything() {
            if (focus.session) { focus.removeAllListeners('ended'); focus.session = null; }
            notices.clear();
            closeWindow(breakWindow);
            unsaved = null;
            sessionKey = null;
            settings = { ...db.getSettings(), startAtLogin: false };
            applySettings();
            db.deleteAllData();
            app.relaunch();
            app.exit(0);
        },
    };
}

module.exports = { createCore };
