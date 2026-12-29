/**
 * breakEngine.js — Decides when a break is due, from real screen time.
 *
 * It only counts seconds when the keyboard or mouse was used in the last minute.
 * If you walk away, that already is a break, so the counters start again.
 * It never sees what you type or which app is open: only how long the computer was idle.
 */

const { EventEmitter } = require('events');

const AWAY_AFTER = 60;        // idle seconds before we stop counting
const EYES_RESTED_AFTER = 180;
const BODY_RESTED_AFTER = 300;
const MERGE_WINDOW = 180;     // a movement break this close replaces the eye break

class BreakEngine extends EventEmitter {
    constructor(settings) {
        super();
        this.settings = settings;
        this.used = { eye: 0, move: 0, water: 0 };
        this.lastTick = null;
        this.awayFor = 0;
        this.active = null;       // break that is being shown now
        this.snoozedUntil = 0;
        this.pausedUntil = 0;
        this.focusing = false;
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
     * @param {{ focusing?: boolean, locked?: boolean }} context
     */
    tick(now, idleSeconds, { focusing = false, locked = false } = {}) {
        const passed = this.lastTick === null ? 0 : Math.max(0, (now - this.lastTick) / 1000);
        this.lastTick = now;
        this.focusing = focusing;

        // A long gap means the computer was asleep, so nobody was looking at it.
        const slept = passed > AWAY_AFTER;
        const away = slept || locked || idleSeconds >= AWAY_AFTER;

        if (away) {
            this.awayFor = Math.max(this.awayFor + passed, slept || locked ? 0 : idleSeconds);
            if (this.awayFor >= EYES_RESTED_AFTER) this.used.eye = 0;
            if (this.awayFor >= BODY_RESTED_AFTER) this.used.move = 0;
            return;
        }
        this.awayFor = 0;

        if (this.active) return;

        this.used.eye += passed;
        this.used.move += passed;
        this.used.water += passed;
        if (passed > 0) this.emit('screen', passed, now);

        if (focusing || this.isPaused(now) || now < this.snoozedUntil) return;

        if (this.used.water >= this.limit('water')) {
            this.used.water = 0;
            this.emit('water');
        }

        const eyeDue = this.used.eye >= this.limit('eye');
        const moveDue = this.used.move >= this.limit('move')
            || (eyeDue && this.used.move >= this.limit('move') - MERGE_WINDOW);
        if (moveDue) this.begin('move');
        else if (eyeDue) this.begin('eye');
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
        this.used.eye = 0;
        if (kind === 'move') this.used.move = 0;
        this.emit('finished', kind, done);
        return kind;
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
        if (now < this.snoozedUntil) inSeconds = Math.max(inSeconds, (this.snoozedUntil - now) / 1000);

        let state = 'counting';
        if (this.active) state = 'break';
        else if (this.isPaused(now)) state = 'paused';
        else if (!Number.isFinite(inSeconds)) state = 'off';
        else if (this.focusing) state = 'focus';
        else if (this.awayFor > 0) state = 'away';

        const every = this.limit(kind);
        return {
            state,
            kind,
            inSeconds: Number.isFinite(inSeconds) ? Math.round(inSeconds) : null,
            progress: Number.isFinite(every) ? Math.min(1, this.used[kind] / every) : 0,
            pausedUntil: this.isPaused(now) && Number.isFinite(this.pausedUntil) ? this.pausedUntil : null,
        };
    }
}

module.exports = BreakEngine;
