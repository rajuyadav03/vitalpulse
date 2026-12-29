/**
 * frames.js — One clock for all moving pictures.
 * They draw in the same moment, about 30 times a second, so the window is put together once
 * for all of them. This needs much less of the computer than one clock for each picture.
 */

const EVERY = 1000 / 30;
const EARLY = 8;      // so much too early is fine: the screen decides the exact moment
const WAKE = 18;      // stop sleeping so long before the next picture, because timers can ring some milliseconds late
const jobs = new Map();
let running = false;
let last = 0;
let turn = 0;

function frame(time) {
    if (!jobs.size) { running = false; return; }
    // After a sleep the first answer can belong to a moment that has passed already.
    if (time - last < EVERY - EARLY) { requestAnimationFrame(frame); return; }
    last = time;
    turn++;
    const resting = turn % 3 && !document.hasFocus();
    try {
        for (const [job, { restful }] of [...jobs]) if (!(restful && resting)) job(time);
    } finally {
        setTimeout(() => requestAnimationFrame(frame), Math.max(0, EVERY - WAKE - (performance.now() - time)));
    }
}

/**
 * Calls `job(time)` for every picture. Returns a function that stops it.
 * @param {{ restful?: boolean }} options - restful: move slowly while you work in another window
 */
export function everyFrame(job, { restful = false } = {}) {
    jobs.set(job, { restful });
    if (!running) { running = true; requestAnimationFrame(frame); }
    return () => jobs.delete(job);
}
