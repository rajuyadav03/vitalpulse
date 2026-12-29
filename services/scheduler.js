/**
 * scheduler.js — Fires reminders at a time of day ("13:00").
 * It checks the clock on every tick instead of keeping long timers,
 * so it stays correct after sleep, clock changes and edits.
 */

const { EventEmitter } = require('events');
const { isTime, toMinutes } = require('./dates');

const LATE_LIMIT = 10 * 60000; // after waking from sleep, older reminders are not useful

function runsOn(repeat, date) {
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    if (repeat === 'weekdays') return !weekend;
    if (repeat === 'weekends') return weekend;
    return true;
}

function timeOn(date, time, dayOffset = 0) {
    const minutes = toMinutes(time);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + dayOffset, Math.floor(minutes / 60), minutes % 60);
}

class Scheduler extends EventEmitter {
    constructor() {
        super();
        this.items = [];
        this.lastTick = null;
    }

    /** @param {Array<{ id, time, title, detail, type, repeat }>} items */
    setItems(items) {
        this.items = items.filter((item) => isTime(item.time));
    }

    tick(now) {
        const from = this.lastTick;
        this.lastTick = now;
        if (from === null || now <= from) return;

        for (const item of this.items) {
            // Look at yesterday too, for a reminder just before midnight.
            for (const offset of [0, -1]) {
                const at = timeOn(new Date(now), item.time, offset);
                const ms = at.getTime();
                if (ms > from && ms <= now && now - ms <= LATE_LIMIT && runsOn(item.repeat, at)) {
                    this.emit('reminder', item);
                }
            }
        }
    }

    /** The next reminders, soonest first. */
    upcoming(now, limit = 4) {
        const today = new Date(now);
        const list = [];
        for (const item of this.items) {
            for (let offset = 0; offset < 8; offset++) {
                const at = timeOn(today, item.time, offset);
                if (at.getTime() > now && runsOn(item.repeat, at)) {
                    list.push({ ...item, at: at.getTime() });
                    break;
                }
            }
        }
        return list.sort((a, b) => a.at - b.at).slice(0, limit);
    }
}

module.exports = Scheduler;
