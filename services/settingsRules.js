/**
 * settingsRules.js — Default settings and the rules for each one.
 * Anything that is unknown or out of range is dropped or pulled back into range.
 */

const DEFAULTS = {
    breaksOn: true,
    eyeEvery: 20,        // minutes of screen time between eye breaks (0 = off)
    eyeSeconds: 20,
    moveEvery: 50,       // minutes of screen time between movement breaks (0 = off)
    moveSeconds: 120,
    breakStyle: 'full',  // 'full' = whole screen, 'card' = small card in the corner
    waterEvery: 90,      // minutes of screen time between water reminders (0 = off)
    planReminders: true,
    sound: true,
    focusMinutes: 45,
    theme: 'system',
    startAtLogin: false,
    aiModel: 'gemini-3.5-flash-lite',
};

const number = (min, max) => (value) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};
const numberOrOff = (min, max) => (value) => (Number(value) === 0 ? 0 : number(min, max)(value));
const oneOf = (...list) => (value) => (list.includes(value) ? value : undefined);
const yesNo = (value) => (typeof value === 'boolean' ? value : undefined);

const RULES = {
    breaksOn: yesNo,
    eyeEvery: numberOrOff(5, 120),
    eyeSeconds: number(10, 120),
    moveEvery: numberOrOff(15, 240),
    moveSeconds: number(30, 600),
    breakStyle: oneOf('full', 'card'),
    waterEvery: numberOrOff(15, 240),
    planReminders: yesNo,
    sound: yesNo,
    focusMinutes: number(5, 180),
    theme: oneOf('system', 'light', 'dark'),
    startAtLogin: yesNo,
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

module.exports = { DEFAULTS, cleanSettings };
