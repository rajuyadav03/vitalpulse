/**
 * core.js — Connects the services with the windows.
 * One clock ticks every second and drives breaks, focus and reminders.
 */

const { app, globalShortcut, nativeTheme, powerMonitor, safeStorage, net } = require('electron');
const db = require('../services/dbService');
const BreakEngine = require('../services/breakEngine');
const FocusTimer = require('../services/focusTimer');
const Scheduler = require('../services/scheduler');
const Notices = require('./notices');
const ai = require('../services/aiService');
const { readPlan, defaultPlan } = require('../services/plan');
const { dayKey, addDays, weekStart, toMinutes } = require('../services/dates');
const insights = require('../services/insights');
const { pickMoves, stepsFor } = require('../services/moves');
const { createBusyWatch } = require('./busy');
const { createUpdates } = require('./updates');
const windows = require('./windows');

const SAVE_EVERY = 30000;
const HINT_SECONDS = 4.6;
const BREATHE_SECONDS = 60;
const WELL_DONE = 1900;       // how long the break screen says "well done" before it closes
const CHECK_IN_HEIGHT = 218;
const SETTLE_IN = 30 * 60000; // the evening question never comes right after the start

const canStartAtLogin = () => app.isPackaged && process.platform !== 'linux';

/**
 * @param {Function} onChange - something changed, for the icon near the clock
 * @param {Function} wakeWindow - make the app window again, without showing it
 */
function createCore({ onChange, wakeWindow }) {
    let settings = db.getSettings();
    let mainWindow = null;
    let noticeWindow = null;
    let breakWindow = null;
    let hintWindow = null;
    let miniWindow = null;
    let locked = false;
    let currentBreak = null;
    let nextCheckIn = Date.now() + SETTLE_IN; // do not ask before this moment
    let unsaved = null;       // screen time not written yet: { at, seconds }
    let lastSave = Date.now();
    let sessionKey = null;    // used only when the system cannot encrypt the key
    let clock = null;

    const engine = new BreakEngine(settings);
    const focus = new FocusTimer();
    const scheduler = new Scheduler();
    const busy = createBusyWatch(() => settings);
    const updates = createUpdates({ db, isOn: () => settings.checkUpdates, onFound: () => changed() });

    /* ─────────── Windows ─────────── */

    const isDark = () => nativeTheme.shouldUseDarkColors;
    const send = (win, channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };

    function closeWindow(win) {
        if (win && !win.isDestroyed()) win.destroy();
    }

    const notices = new Notices({
        show() {
            const card = notices.visible();
            if (noticeWindow && !noticeWindow.isDestroyed()) {
                windows.resizeNotice(noticeWindow, card.height);
                send(noticeWindow, 'overlay', card);
            } else noticeWindow = windows.createNoticeWindow({ dark: isDark(), height: card.height });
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
            async onAction(action) {
                if (action === 'snooze') { engine.snooze(5, Date.now()); changed(); return; }
                if (action === 'skip') { endBreak(false); return; }
                // A call can start in these few seconds. Then the break goes back and waits.
                if (action === 'timeout' && await busy.check(2000)) { engine.putBack(); changed(); return; }
                if (engine.active === kind) startBreak(kind);
            },
        });
    });

    /** What hurt this week comes first, then what you picked in the setup. */
    function areasNow() {
        const recent = insights.painCount(db.getDays(addDays(dayKey(), -6), 7)).map((p) => p.area);
        return [...new Set([...recent, ...settings.areas])];
    }

    function movesNow(seconds) {
        const turn = db.getValue('moveTurn') || 0;
        db.setValue('moveTurn', (turn + 1) % 10000);
        return pickMoves(areasNow(), turn, stepsFor(seconds));
    }

    function startBreak(kind) {
        const seconds = { eye: settings.eyeSeconds, move: settings.moveSeconds, breathe: BREATHE_SECONDS }[kind];
        currentBreak = {
            type: 'break', kind, seconds, steps: kind === 'move' ? movesNow(seconds) : [],
            sound: settings.sound, scene: settings.scene, motion: settings.motion, endsAt: Date.now() + seconds * 1000,
        };
        closeWindow(hintWindow);
        if (settings.breakStyle === 'card' && kind !== 'breathe') {
            notices.push({ ...currentBreak, seconds: 0, total: seconds, urgent: true, onAction: () => endBreak(false) });
        } else {
            closeWindow(breakWindow);
            const win = windows.createBreakWindow();
            breakWindow = win;
            // Another program can keep the keyboard, so Esc is heard everywhere while the break is there.
            globalShortcut.register('Escape', () => endBreak(false));
            win.on('closed', () => {
                if (breakWindow !== win) return;
                breakWindow = null;
                globalShortcut.unregister('Escape');
            });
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
        if (done && shown && breakWindow) {
            // Say "well done" for a moment, then give the screen back.
            const win = breakWindow;
            send(win, 'overlay', { ...shown, finished: true, taken: db.getDay().breaksDone });
            setTimeout(() => closeWindow(win), WELL_DONE);
        } else closeWindow(breakWindow);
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

    engine.on('hint', (kind) => {
        closeWindow(hintWindow);
        const win = windows.createHintWindow(kind);
        hintWindow = win;
        setTimeout(() => closeWindow(win), HINT_SECONDS * 1000);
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
        closeWindow(miniWindow);
        miniWindow = null;
        changed();
    });

    /** The app window plays the focus sound, so it must be there, also when nobody sees it. */
    const needsWindow = () => focus.isRunning() && settings.focusSound !== 'off';

    /** Is the app window on the screen? A minimised one still says that it is visible or focused on some systems. */
    const isOpen = () => Boolean(mainWindow) && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized();

    /** The small timer is there while you focus and look at another window. */
    function updateMini() {
        if (!focus.session || !settings.miniTimer || (isOpen() && mainWindow.isFocused())) {
            if (miniWindow && !miniWindow.isDestroyed()) miniWindow.hide();
            return;
        }
        if (!miniWindow || miniWindow.isDestroyed()) {
            miniWindow = windows.createMiniWindow(db.getValue('miniPlace'));
            miniWindow.on('moved', () => { const { x, y } = miniWindow.getBounds(); db.setValue('miniPlace', { x, y }); });
            miniWindow.once('ready-to-show', () => { if (miniWindow && !miniWindow.isDestroyed()) miniWindow.showInactive(); });
        } else if (!miniWindow.isVisible()) miniWindow.showInactive();
        send(miniWindow, 'live', live());
    }

    /* ─────────── How the day felt ─────────── */

    /** Asked once in the evening, and once more later if nobody answered. */
    function askAboutDay(now) {
        if (!settings.checkInAt || now < nextCheckIn || engine.awayFor > 0 || focus.isRunning() || currentBreak) return;
        const time = new Date(now);
        if (time.getHours() * 60 + time.getMinutes() < toMinutes(settings.checkInAt)) return;
        const day = dayKey(time);
        const asked = db.getValue('checkInAsked');
        const times = asked?.day === day ? asked.times : 0;
        nextCheckIn = now + 45 * 60000;
        if (times >= 2 || db.getCheckin(day).answered) return;
        db.setValue('checkInAsked', { day, times: times + 1 });
        notices.push({
            type: 'checkin',
            title: 'How did today feel?',
            body: 'One click. It helps VitalPulse find what is good for you.',
            seconds: 60,
            height: CHECK_IN_HEIGHT,
            onAction(action) { if (action === 'skip') db.setValue('checkInAsked', { day, times: 2 }); changed(); },
        });
    }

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
            keepFor: item.type === 'own' ? 4 * 3600000 : undefined, // your own reminders survive a long meeting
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

    /** Look for a call only when it matters: just before something is due, or when the mouse stops. */
    function watchBusy(now, idle) {
        if (currentBreak) { busy.clear(); return; }
        if (busy.get() || engine.dueWithin(30) || (idle >= 45 && idle < 900) || scheduler.upcoming(now, 1)[0]?.at - now < 30000) busy.check();
    }

    function tick() {
        const now = Date.now();
        const idle = idleSeconds();
        watchBusy(now, idle);
        engine.tick(now, idle, { focusing: focus.isRunning(), locked, busy: busy.get() });
        focus.tick(now);
        scheduler.tick(now);
        notices.hold(engine.awayFor > 0 || engine.isPaused(now) || Boolean(engine.busy));
        askAboutDay(now);
        updateMini();
        if (!mainWindow && needsWindow()) wakeWindow();
        if (currentBreak) {
            const left = currentBreak.endsAt - now;
            // Much more time left than the break is long means the computer's clock was changed.
            if (left <= 0 || left > (currentBreak.seconds + 5) * 1000) endBreak(true);
        }
        if (now - lastSave > SAVE_EVERY) saveScreenTime();
        if (isOpen()) send(mainWindow, 'live', live());
    }

    function live() {
        const now = Date.now();
        return { day: dayKey(), breaks: engine.status(now), focus: focus.status(), upcoming: scheduler.upcoming(now, 4), update: updates.found() };
    }

    /* ─────────── AI ─────────── */

    async function getApiKey() {
        if (sessionKey) return sessionKey;
        const saved = db.getValue('apiKey');
        if (saved && await safeStorage.isAsyncEncryptionAvailable()) {
            try { return (await safeStorage.decryptStringAsync(Buffer.from(saved, 'base64'))).result; } catch { /* saved on another computer */ }
        }
        return process.env.GEMINI_API_KEY || '';
    }

    async function setApiKey(key) {
        sessionKey = null;
        if (!key) db.setValue('apiKey', null);
        else if (await safeStorage.isAsyncEncryptionAvailable()) db.setValue('apiKey', (await safeStorage.encryptStringAsync(key)).toString('base64'));
        else sessionKey = key;
        return { saved: !sessionKey };
    }

    async function askAi(work) {
        const key = await getApiKey();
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
        const recent = db.getDays(addDays(today, -59), 60);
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
            helps: insights.whatHelps(recent, targets),
            pains: insights.painCount(recent.slice(-30)),
        };
    }

    return {
        db,
        focus,
        engine,
        notices,
        updates,
        live,
        getPlan,
        getInsights,
        takeBreak,
        endBreak,
        changed,
        setApiKey,
        hasApiKey: async () => Boolean(await getApiKey()),
        canStartAtLogin,

        needsWindow,
        setWindow(win) { mainWindow = win; },

        start() {
            applySettings();
            clock = setInterval(tick, 1000);
            powerMonitor.on('lock-screen', () => { locked = true; });
            powerMonitor.on('unlock-screen', () => { locked = false; });
            powerMonitor.on('suspend', saveScreenTime);
            updates.start();
            tick();
        },

        stop() {
            clearInterval(clock);
            if (focus.session) focus.stop(Date.now());
            saveScreenTime();
            notices.clear();
            updates.stop();
            for (const win of [breakWindow, hintWindow, miniWindow]) closeWindow(win);
        },

        getSettings: () => ({ ...settings, canStartAtLogin: canStartAtLogin(), canSeeCalls: busy.supported }),
        saveSettings(patch) {
            settings = db.saveSettings(patch);
            applySettings();
            changed();
        },

        /** First start: the answer to one question becomes the settings. */
        finishSetup(answers) {
            if (!db.getRoutine()) db.saveRoutine(defaultPlan(db.getProfile() || {}));
            nextCheckIn = Date.now() + SETTLE_IN;
            this.saveSettings(answers);
        },

        getToday() {
            saveScreenTime();
            const activeDays = db.getActiveDays();
            return {
                ...db.getDay(),
                targets: db.getTargets(),
                goals: db.getGoals(),
                later: db.getLaterGoals(),
                streak: insights.streak(activeDays, dayKey()),
                isNew: activeDays.length === 0,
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
            else if (win === noticeWindow) {
                if (action === 'stay') notices.stay(id);
                else notices.act(id, action);
            }
        },

        deleteEverything() {
            if (focus.session) { focus.removeAllListeners('ended'); focus.session = null; }
            notices.clear();
            for (const win of [breakWindow, hintWindow, miniWindow]) closeWindow(win);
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
