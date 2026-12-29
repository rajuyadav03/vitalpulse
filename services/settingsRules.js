/**
 * settingsRules.js — Default settings and the rules for each one.
 * Anything that is unknown or out of range is dropped or pulled back into range.
 */

const { isTime } = require('./dates');

const DEFAULTS = {
    areas: [],              // what bothers you, chosen in the setup: decides which stretches you get
    breaksOn: true,
    eyeEvery: 20,           // minutes of screen time between eye breaks (0 = off)
    eyeSeconds: 20,
    moveEvery: 50,          // minutes of screen time between movement breaks (0 = off)
    moveSeconds: 120,
    breakStyle: 'full',     // 'full' = whole screen, 'card' = small card in the corner
    waterEvery: 90,         // minutes of screen time between water reminders (0 = off)
    blinkEvery: 0,          // minutes between tiny "blink" hints (0 = off)
    postureEvery: 0,        // minutes between tiny "sit tall" hints (0 = off)
    waitInCalls: true,      // hold breaks while the microphone or camera is in use
    waitInFullScreen: true, // hold breaks while a video, game or slide show fills the screen
    ignoredApps: [],        // apps that may use the microphone without holding breaks
    planReminders: true,
    checkInAt: '18:00',     // when to ask how the day was ('' = never)
    sound: true,
    focusMinutes: 45,
    focusSound: 'off',
    soundVolume: 50,
    miniTimer: true,        // small timer on top of other windows while you focus
    theme: 'system',
    scene: 'auto',          // 'auto' follows the time of day
    motion: true,           // moving sky and water
    startAtLogin: false,
    checkUpdates: true,
    aiModel: 'gemini-3.5-flash-lite',
};

const AREAS = ['eyes', 'neck', 'shoulders', 'back', 'wrists', 'energy', 'stress', 'water'];

const number = (min, max) => (value) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};
const numberOrOff = (min, max) => (value) => (Number(value) === 0 ? 0 : number(min, max)(value));
const oneOf = (...list) => (value) => (list.includes(value) ? value : undefined);
const listOf = (max, check) => (value) => (Array.isArray(value) ? [...new Set(value.map(check).filter((item) => item !== undefined))].slice(0, max) : undefined);
const yesNo = (value) => (typeof value === 'boolean' ? value : undefined);

const RULES = {
    areas: listOf(AREAS.length, oneOf(...AREAS)),
    breaksOn: yesNo,
    eyeEvery: numberOrOff(5, 120),
    eyeSeconds: number(10, 120),
    moveEvery: numberOrOff(15, 240),
    moveSeconds: number(30, 600),
    breakStyle: oneOf('full', 'card'),
    waterEvery: numberOrOff(15, 240),
    blinkEvery: numberOrOff(3, 60),
    postureEvery: numberOrOff(5, 120),
    waitInCalls: yesNo,
    waitInFullScreen: yesNo,
    ignoredApps: listOf(50, (name) => (typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : undefined)),
    planReminders: yesNo,
    checkInAt: (value) => (value === '' || isTime(value) ? value : undefined),
    sound: yesNo,
    focusMinutes: number(5, 180),
    focusSound: oneOf('off', 'rain', 'ocean', 'wind', 'brown'),
    soundVolume: number(0, 100),
    miniTimer: yesNo,
    theme: oneOf('system', 'light', 'dark'),
    scene: oneOf('auto', 'dawn', 'day', 'dusk', 'night'),
    motion: yesNo,
    startAtLogin: yesNo,
    checkUpdates: yesNo,
    aiModel: (value) => (typeof value === 'string' && /^[a-z0-9][a-z0-9.-]{2,60}$/.test(value.trim()) ? value.trim() : undefined),
};

/** Keep only the valid parts of a settings change. */
function cleanSettings(patch) {
    const clean = {};
    for (const [key, value] of Object.entries(patch || {})) {
        const result = RULES[key] ? RULES[key](value) : undefined;
        if (result !== undefined) clean[key] = result;
    }
    return clean;
}

module.exports = { AREAS, DEFAULTS, cleanSettings };
