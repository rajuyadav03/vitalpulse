/**
 * dates.js — Day and time helpers.
 * Everything uses the computer's own time zone, so "today" starts at local midnight.
 */

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD. */
function dayKey(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Move a YYYY-MM-DD day by a number of days (safe across clock changes). */
function addDays(day, amount) {
    const [y, m, d] = day.split('-').map(Number);
    return dayKey(new Date(y, m - 1, d + amount, 12));
}

/** Monday of the week that contains the given day. */
function weekStart(day) {
    const [y, m, d] = day.split('-').map(Number);
    const weekday = new Date(y, m - 1, d, 12).getDay();
    return addDays(day, -((weekday + 6) % 7));
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

const isTime = (value) => typeof value === 'string' && TIME.test(value);

/** "07:30" → 450 */
function toMinutes(time) {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
}

/** 450 → "07:30". Wraps around midnight in both directions. */
function toTime(minutes) {
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Does this language write 7:30 PM, and not 19:30? Some systems give names that JavaScript does not know, like "en-US@posix". */
function writesPm(language) {
    try {
        return new Intl.DateTimeFormat(language, { hour: 'numeric' }).resolvedOptions().hour12;
    } catch {
        return false;
    }
}

module.exports = { dayKey, addDays, weekStart, isTime, toMinutes, toTime, writesPm };
