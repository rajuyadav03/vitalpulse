/**
 * focusTimer.js — One focus session at a time.
 * Runs in the main process, so it keeps going when the window is closed.
 */

const { EventEmitter } = require('events');

const SLEEP_GAP = 60000;

class FocusTimer extends EventEmitter {
    constructor() {
        super();
        this.session = null;
        this.lastTick = null;
    }

    start({ minutes, label = '' }, now) {
        if (this.session) return false;
        this.session = {
            label,
            minutes,
            startedAt: now,
            left: minutes * 60000,
            running: true,
        };
        this.lastTick = now;
        return true;
    }

    tick(now) {
        const s = this.session;
        const passed = this.lastTick === null ? 0 : now - this.lastTick;
        this.lastTick = now;
        // A long gap means the computer was asleep: that is not focus time.
        if (!s || !s.running || passed <= 0 || passed > SLEEP_GAP) return;
        s.left -= passed;
        if (s.left <= 0) this._end(true, now);
    }

    pause(now) {
        this.tick(now);
        if (this.session) this.session.running = false;
    }

    resume(now) {
        this.lastTick = now;
        if (this.session) this.session.running = true;
    }

    /** Stop early. The minutes already done are still reported. */
    stop(now) {
        this.tick(now);
        if (this.session) this._end(false, now);
    }

    isRunning() {
        return Boolean(this.session && this.session.running);
    }

    status() {
        const s = this.session;
        if (!s) return { state: 'idle' };
        return {
            state: s.running ? 'running' : 'paused',
            label: s.label,
            minutes: s.minutes,
            secondsLeft: Math.max(0, Math.ceil(s.left / 1000)),
            startedAt: s.startedAt,
        };
    }

    _end(completed, now) {
        const s = this.session;
        this.session = null;
        const minutes = Math.round((s.minutes * 60000 - Math.max(0, s.left)) / 60000);
        this.emit('ended', { label: s.label, planned: s.minutes, minutes, startedAt: s.startedAt, endedAt: now, completed });
    }
}

module.exports = FocusTimer;
