/**
 * sound.js — Every sound of the app is made here with numbers. There are no sound files.
 */

export const SOUNDS = [['off', 'Quiet'], ['rain', 'Rain'], ['ocean', 'Ocean'], ['wind', 'Wind'], ['brown', 'Hum']];
const JOIN = 1.5; // seconds where the end of a loop melts into its start
const FADE = 1.4;
const PIECE = 6000; // values that are made in one go

/** White noise is the same at every pitch. Pink and brown are softer, like nature. */
function noise(kind) {
    let [a, b, c, brown] = [0, 0, 0, 0];
    return () => {
        const white = Math.random() * 2 - 1;
        if (kind === 'brown') { brown = brown * 0.996 + white * 0.045; return brown * 2.2; }
        a = 0.99765 * a + white * 0.099046;
        b = 0.963 * b + white * 0.2965164;
        c = 0.57 * c + white * 1.0526913;
        return (a + b + c + white * 0.1848) * 0.22;
    };
}

const DRAW = {
    brown: { seconds: 14, rate: 22050, make: () => noise('brown') },
    /** Soft hiss with many small drops on top. */
    rain: {
        seconds: 12,
        rate: 44100,
        make(rate) {
            const hiss = noise('pink');
            const low = noise('brown');
            let drops = [];
            let before = 0;
            return () => {
                if (Math.random() < 42 / rate) drops.push({ size: 0.03 + Math.random() ** 3 * 0.2, pitch: 900 + Math.random() * 2600, at: 0, length: 0.006 + Math.random() * 0.03 });
                let sum = 0;
                for (const drop of drops) { sum += drop.size * Math.exp(-drop.at / drop.length) * Math.sin(drop.at * drop.pitch * 6.283); drop.at += 1 / rate; }
                if (drops.length && drops[0].at > 0.25) drops = drops.filter((drop) => drop.at < drop.length * 7);
                const now = hiss();
                const bright = now - before * 0.72; // less of the dull part
                before = now;
                return bright * 0.62 + low() * 0.10 + sum;
            };
        },
    },
    /** Three waves that roll in, break and run back. */
    ocean: {
        seconds: 30,
        rate: 22050,
        make(rate) {
            const deep = noise('brown');
            const foam = noise('pink');
            const waves = [[1, 1], [11.5, 0.78], [20.5, 0.92]];
            let at = 0;
            return () => {
                const t = at / rate;
                at++;
                let [body, top] = [0.22, 0.05];
                for (const [start, size] of waves) {
                    const age = (((t - start) % 30) + 30) % 30;
                    const rise = Math.min(1, age / 3.4);
                    const wave = age < 9.5 ? rise * rise * Math.exp(-Math.max(0, age - 3.4) / 1.9) : 0;
                    body += wave * size * 0.75;
                    top += (age < 9.5 && age > 2.2 ? Math.min(1, (age - 2.2) / 1.6) * Math.exp(-Math.max(0, age - 3.8) / 2.3) : 0) * size * 0.62;
                }
                return deep() * body + foam() * top;
            };
        },
    },
    wind: { seconds: 14, rate: 22050, make: () => noise('pink') },
};

const rest = () => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0); });

/**
 * One loop of a sound. The two ears get different noise, so it feels wide.
 * It is made in small pieces, so the window goes on moving.
 */
export async function makeLoop(audio, kind) {
    const { seconds, rate, make } = DRAW[kind];
    const length = seconds * rate;
    const join = JOIN * rate;
    const buffer = audio.createBuffer(2, length, rate);
    for (let ear = 0; ear < 2; ear++) {
        const next = make(rate);
        const data = buffer.getChannelData(ear);
        for (let i = 0; i < length; i++) {
            data[i] = next();
            if (i % PIECE === 0) await rest();
        }
        for (let i = 0; i < join; i++) {
            const t = (i / join) * (Math.PI / 2);
            data[i] = data[i] * Math.sin(t) + next() * Math.cos(t);
        }
    }
    return buffer;
}

/** Connects the loop with what makes it alive. Returns the last part of the chain. */
export function shapeSound(audio, source, kind) {
    const slow = (seconds, amount, target) => {
        const swing = audio.createOscillator();
        const size = audio.createGain();
        swing.frequency.value = 1 / seconds;
        size.gain.value = amount;
        swing.connect(size).connect(target);
        swing.start();
        return swing;
    };
    const filter = audio.createBiquadFilter();
    const level = audio.createGain();
    source.connect(filter).connect(level);
    const swings = [];
    if (kind === 'wind') {
        filter.type = 'bandpass';
        filter.frequency.value = 420;
        filter.Q.value = 0.9;
        level.gain.value = 1.2;
        swings.push(slow(13, 190, filter.frequency), slow(5.3, 90, filter.frequency), slow(9.1, 0.42, level.gain));
    } else {
        filter.type = 'lowpass';
        filter.frequency.value = { rain: 9000, ocean: 5200, brown: 620 }[kind];
        level.gain.value = { rain: 1.1, ocean: 0.37, brown: 0.36 }[kind]; // also at full volume nothing is cut off
    }
    return { out: level, swings };
}

/** Plays one background sound at a time, with soft changes between them. */
export function createPlayer() {
    let audio = null;
    let playing = null;
    let wanted = 'off';
    let target = 0;
    const loops = {};

    const stop = (sound) => {
        const now = audio.currentTime;
        sound.volume.gain.cancelScheduledValues(now);
        sound.volume.gain.setValueAtTime(sound.volume.gain.value, now);
        sound.volume.gain.linearRampToValueAtTime(0, now + FADE);
        [sound.source, ...sound.swings].forEach((part) => part.stop(now + FADE + 0.1));
    };
    return {
        /** @param {string} kind - rain, ocean, wind, brown or off
         *  @param {number} loud - 0 to 100 */
        async play(kind, loud = 50) {
            wanted = kind;
            target = (loud / 100) ** 1.6 * 0.9;
            if (playing?.kind === kind) { playing.volume.gain.setTargetAtTime(target, audio.currentTime, 0.08); return; }
            if (playing) { stop(playing); playing = null; }
            if (kind === 'off') return;
            audio ??= new AudioContext();
            audio.resume();
            loops[kind] ??= makeLoop(audio, kind);
            const loop = await loops[kind];
            if (wanted !== kind || playing) return; // another sound was chosen in the meantime
            const source = audio.createBufferSource();
            source.buffer = loop;
            source.loop = true;
            const volume = audio.createGain();
            volume.gain.setValueAtTime(0, audio.currentTime);
            volume.gain.linearRampToValueAtTime(target, audio.currentTime + FADE);
            const { out, swings } = shapeSound(audio, source, kind);
            out.connect(volume).connect(audio.destination);
            source.start();
            playing = { kind, source, volume, swings };
        },

    };
}

let shared = null;
/** One soft bell. Used for the end of a break and for slow breathing. */
export function bell(pitch, { delay = 0, loud = 0.12, seconds = 0.75 } = {}) {
    try {
        shared ??= new AudioContext();
        const at = shared.currentTime + delay;
        for (const [part, share] of [[1, 1], [2.01, 0.22], [3.02, 0.07]]) {
            const tone = shared.createOscillator();
            const volume = shared.createGain();
            tone.frequency.value = pitch * part;
            volume.gain.setValueAtTime(0, at);
            volume.gain.linearRampToValueAtTime(loud * share, at + 0.03);
            volume.gain.exponentialRampToValueAtTime(0.0008, at + seconds / part ** 0.5);
            tone.connect(volume).connect(shared.destination);
            tone.start(at);
            tone.stop(at + seconds + 0.05);
        }
    } catch { /* no sound device */ }
}

/** Two soft notes, so you know the break is over while you look away. */
export function chime() {
    bell(523.25);
    bell(783.99, { delay: 0.22 });
}
