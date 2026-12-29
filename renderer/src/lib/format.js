/** Small helpers for showing times and days. */

const pad = (n) => String(n).padStart(2, '0');

/** 11520 → "3 h 12 min" */
export function duration(seconds) {
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
}

/** 20 → "20 s", 120 → "2 min" */
export const brief = (seconds) => (seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 6) / 10} min`);

/** 754 → "12:34" */
export const clock = (seconds) => `${pad(Math.floor(seconds / 60))}:${pad(Math.floor(seconds % 60))}`;

let hour12 = false;
export const setClockStyle = (value) => { hour12 = value; };

/** 1170 → "19:30" or "7:30 PM", like the rest of the computer */
export function minuteToTime(minute, brief = false) {
    const h = Math.floor(minute / 60) % 24;
    const m = Math.round(minute) % 60;
    if (!hour12) return `${pad(h)}:${pad(m)}`;
    return `${h % 12 || 12}${brief && m === 0 ? '' : `:${pad(m)}`} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "19:30" → the same time as shown to the user */
export const showTime = (time) => minuteToTime(timeToMinute(time));

export function momentToTime(ms) {
    const at = new Date(ms);
    return minuteToTime(at.getHours() * 60 + at.getMinutes());
}

export function timeToMinute(time) {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
}

export function dayDate(day) {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
}

export const dayLabel = (day, options = { weekday: 'long', day: 'numeric', month: 'long' }) => dayDate(day).toLocaleDateString('en-GB', options);

export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** 7.5 → "7.5", 8 → "8" */
export const short = (n) => String(Math.round(n * 10) / 10);

/** Removes the technical start that Electron adds to error messages. */
export const errorText = (err) => String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
