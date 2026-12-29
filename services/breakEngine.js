/**
 * breakEngine.js — Decides when a break is due, from real screen time.
 *
 * It only counts seconds when the keyboard or mouse was used in the last minute.
 * If you walk away, that already is a break, so the counters start again.
 * In a call or behind a full-screen app the time still counts, but breaks wait until it is over.
 * It never sees what you type: only how long the computer was idle.
 */

const { EventEmitter } = require('events');

const AWAY_AFTER = 60;        // idle seconds before we stop counting
const EYES_RESTED_AFTER = 180;
const BODY_RESTED_AFTER = 300;
const MERGE_WINDOW = 180;     // a movement break this close replaces the eye break
const AFTER_BUSY = 45;        // seconds of peace after a call or a full-screen app ends
const HINTS = ['blink', 'posture'];
const HINT_GAP = 90;          // no hint when a real break is this close

class BreakEngine extends EventEmitter {
    constructor(settings) {
        super();
        this.settings = settings;
        this.used = { eye: 0, move: 0, water: 0, blink: 0, posture: 0 };
        this.lastTick = null;
        this.awayFor = 0;
        this.active = null;       // break that is being shown now
        this.snoozedUntil = 0;
        this.pausedUntil = 0;
        this.focusing = false;
        this.busy = null;         // { reason: 'call' | 'fullscreen', app }
        this.busyUntil = 0;
    }

    updateSettings(settings) {
        this.settings = settings;
    }

    /** Seconds of screen time allowed before this kind is due, or Infinity when it is off. */
    limit(kind) {
        const minutes = this.settings[`${kind}Every`];
        if (kind !== 'water' && !this.settings.breaksOn) return Infinity;
        return minutes ? minutes * 60 : Infinity;
    }

    /**
     * Call this about once a second.
     * @param {number} now - milliseconds
     * @param {number} idleSeconds - seconds since the last key press or mouse move
     * @param {{ focusing?: boolean, locked?: boolean, busy?: Object | null }} context
     */
    tick(now, idleSeconds, { focusing = false, locked = false, busy = null } = {}) {
        const passed = this.lastTick === null ? 0 : Math.max(0, (now - this.lastTick) / 1000);
        this.lastTick = now;
        this.focusing = focusing;
        this.busy = locked ? null : busy;

        // A long gap means the computer was asleep, so nobody was looking at it.
        const slept = passed > AWAY_AFTER;
        // In a call you sit in front of the screen, even when you do not touch the mouse.
        const inCall = this.busy?.reason === 'call';
        const away = slept || locked || (idleSeconds >= AWAY_AFTER && !inCall);

        if (away) {
            this.awayFor = Math.max(this.awayFor + passed, slept || locked ? 0 : idleSeconds);
            if (this.awayFor >= EYES_RESTED_AFTER) this.used.eye = this.used.blink = 0;
            if (this.awayFor >= BODY_RESTED_AFTER) this.used.move = this.used.posture = 0;
            return;
        }
        this.awayFor = 0;

        if (this.active) return;

        for (const kind of Object.keys(this.used)) this.used[kind] += passed;
        if (passed > 0) this.emit('screen', passed, now);

        if (this.busy) this.busyUntil = now + AFTER_BUSY * 1000;
        if (focusing || this.isPaused(now) || now < this.busyUntil || now < this.snoozedUntil) return;

        if (this.used.water >= this.limit('water')) {
            this.used.water = 0;
            this.emit('water');
        }

        const eyeDue = this.used.eye >= this.limit('eye');
        const moveDue = this.used.move >= this.limit('move')
            || (eyeDue && this.used.move >= this.limit('move') - MERGE_WINDOW);
        if (moveDue) this.begin('move');
        else if (eyeDue) this.begin('eye');
        else this._hint(now);
    }

    /** At most one tiny hint at a time, and none just before a break. */
    _hint(now) {
        const kind = HINTS.find((name) => this.used[name] >= this.limit(name));
        if (!kind) return;
        this.used[kind] = 0;
        for (const other of HINTS) if (other !== kind) this.used[other] = Math.min(this.used[other], this.limit(other) - 60);
        const next = this.status(now).inSeconds;
        if (next === null || next > HINT_GAP) this.emit('hint', kind);
    }

    /** `quiet` is for a break the user started: no "due" event is needed. */
    begin(kind, quiet = false) {
        if (this.active) return false;
        this.active = kind;
        if (!quiet) this.emit('due', kind);
        return true;
    }

    /** The break ended. `done` is false when it was skipped. */
    finish(done) {
        const kind = this.active;
        if (!kind) return null;
        this.active = null;
        this.used.eye = this.used.blink = 0;
        if (kind === 'move') this.used.move = this.used.posture = 0;
        this.emit('finished', kind, done);
        return kind;
    }

    /** True when a break, a water reminder or a hint comes within these seconds. */
    dueWithin(seconds) {
        return Object.keys(this.used).some((kind) => this.used[kind] >= this.limit(kind) - seconds);
    }

    /** The break is due, but this is a bad moment. It comes back when the call is over. */
    putBack() {
        this.active = null;
    }

    snooze(minutes, now) {
        this.active = null;
        this.snoozedUntil = now + minutes * 60000;
    }

    /** Pause for some minutes, or until resume() when no number is given. */
    pause(minutes, now) {
        this.pausedUntil = minutes ? now + minutes * 60000 : Infinity;
    }

    resume() {
        this.pausedUntil = 0;
        this.snoozedUntil = 0;
        this.busyUntil = 0;
    }

    isPaused(now) {
        return now < this.pausedUntil;
    }

    status(now) {
        const left = (kind) => Math.max(0, this.limit(kind) - this.used[kind]);
        const eye = left('eye');
        const move = left('move');
        const kind = move <= eye + (Number.isFinite(eye) ? MERGE_WINDOW : 0) ? 'move' : 'eye';
        let inSeconds = kind === 'move' ? Math.min(move, Math.max(eye, move - MERGE_WINDOW)) : eye;
        const quietUntil = Math.max(this.snoozedUntil, this.busy ? 0 : this.busyUntil);
        if (now < quietUntil) inSeconds = Math.max(inSeconds, (quietUntil - now) / 1000);

        let state = 'counting';
        if (this.active) state = 'break';
        else if (this.isPaused(now)) state = 'paused';
        else if (!Number.isFinite(inSeconds)) state = 'off';
        else if (this.focusing) state = 'focus';
        else if (this.busy) state = 'busy';
        else if (this.awayFor > 0) state = 'away';

        const every = this.limit(kind);
        return {
            state,
            kind,
            inSeconds: Number.isFinite(inSeconds) ? Math.round(inSeconds) : null,
            progress: Number.isFinite(every) ? Math.min(1, this.used[kind] / every) : 0,
            busy: this.busy,
            pausedUntil: this.isPaused(now) && Number.isFinite(this.pausedUntil) ? this.pausedUntil : null,
        };
    }
}

module.exports = BreakEngine;
