/**
 * poses.js — How the figure moves in every stretch.
 * Each entry gets the time in seconds and returns the parts of the pose that are different from standing still.
 */

import { REST, mirror } from './skeleton.js';

const soft = (t) => t * t * (3 - 2 * t);
const wave = (t, seconds) => (1 - Math.cos((t / seconds) * Math.PI * 2)) / 2;

/** Values at certain moments, with soft movement in between. The list repeats after its last moment. */
export function follow(t, marks) {
    const end = marks.at(-1)[0];
    const at = ((t % end) + end) % end;
    const i = marks.findIndex(([moment]) => moment > at);
    const [from, a] = marks[i - 1];
    const [to, b] = marks[i];
    return a + (b - a) * soft((at - from) / (to - from));
}

/** One side, rest, other side, rest. The value goes from -1 to 1. */
const sides = (t, move = 1.5, hold = 2.6, rest = 0.5) => {
    const one = move + hold + move + rest;
    return follow(t, [[0, 0], [move, 1], [move + hold, 1], [one - rest, 0], [one, 0], [one + move, -1], [one + move + hold, -1], [one * 2 - rest, 0], [one * 2, 0]]);
};
const onOff = (t, move, hold, rest) => follow(t, [[0, 0], [move, 1], [move + hold, 1], [move * 2 + hold, 0], [move * 2 + hold + rest, 0]]);
/** Left arm first, then the right one. */
const change = (t, seconds, pose) => {
    const turn = t % (seconds * 2);
    return turn < seconds ? pose(turn, 1) : mirror({ ...REST, ...pose(turn - seconds, 1) });
};
const breath = (t) => 0.004 * Math.sin(t * 1.5);
const both = (hand, elbow, extra = {}) => ({ handL: [-hand[0], hand[1], hand[2]], handR: hand, elbowL: [-elbow[0], elbow[1], elbow[2]], elbowR: elbow, ...extra });

export const POSES = {
    reach(t) {
        const up = onOff(t, 2.4, 1.8, 0.7);
        const angle = (-80 + 166 * up) * (Math.PI / 180);
        const hand = [0.172 + 0.50 * Math.cos(angle) - 0.10 * up, 0.115 + 0.51 * Math.sin(angle), 0.05];
        return { ...both(hand, [0.5, -0.6, -0.5], { chestL: 1, chestR: 1 }), hip: [0, 0.925 + 0.045 * up, 0], heelL: 0.05 * up, heelR: 0.05 * up, liftL: 0.035 * up, liftR: 0.035 * up, neckPitch: -14 * up, feel: [['sideL', up], ['sideR', up]], height: 1 + 0.32, view: 14 };
    },
    side(t) {
        const s = sides(t, 1.7, 2.2, 0.3);
        return { ...both([0.05, 0.60, 0.02], [1, 0, -0.3], { chestL: 1, chestR: 1 }), lean: 27 * s, hip: [-0.05 * s, 0.925, 0], liftL: 0.03, liftR: 0.03, neckRoll: 5 * s, feel: [['sideL', Math.max(0, s)], ['sideR', Math.max(0, -s)]], height: 1.32, view: 8 };
    },
    neckTilt(t) {
        const s = sides(t);
        return { close: 1, neckRoll: 36 * s, liftL: -0.008 * Math.max(0, s), liftR: -0.008 * Math.max(0, -s), hip: [0, 0.925 + breath(t), 0], feel: [['neckL', Math.max(0, s)], ['neckR', Math.max(0, -s)]] };
    },
    neckTurn(t) {
        const s = sides(t);
        return { close: 1, neckYaw: 66 * s, hip: [0, 0.925 + breath(t), 0], feel: [['neckL', Math.max(0, s)], ['neckR', Math.max(0, -s)]] };
    },
    chinTuck(t) {
        const back = onOff(t, 0.9, 2.6, 0.9);
        return { close: 1, chin: 0.030 - 0.062 * back, neckPitch: 9 * back - 5, view: 68, feel: [['neckBack', back]] };
    },
    shoulderRoll(t) {
        const a = (t / 3.4) * Math.PI * 2;
        const lift = 0.026 + 0.034 * Math.sin(a);
        const open = 0.032 * Math.cos(a + 0.4) + 0.008;
        const up = Math.max(0, Math.sin(a));
        return { close: 0.85, liftL: lift, liftR: lift, openL: open, openR: open, handL: [-0.25, 0.80 + lift * 0.9, 0.04 - open], handR: [0.25, 0.80 + lift * 0.9, 0.04 - open], view: 28, feel: [['topL', 0.4 + 0.6 * up], ['topR', 0.4 + 0.6 * up]] };
    },
    chestOpen(t) {
        const s = onOff(t, 1.8, 3.2, 0.8);
        return { close: 0.8, ...both([0.035, -0.24 + 0.05 * s, -0.17 - 0.08 * s], [0.9, 0, -1], { chestL: 1, chestR: 1 }), openL: 0.045 * s, openR: 0.045 * s, pitch: -9 * s, neckPitch: -8 * s, hip: [0, 0.925, 0.02 * s], view: 42, feel: [['chestL', s], ['chestR', s]] };
    },
    crossArm(t) {
        return change(t, 7.5, (at) => {
            const s = follow(at, [[0, 0], [1.4, 1], [6.1, 1], [7.5, 0]]);
            const pull = s * (0.85 + 0.15 * Math.sin(at * 1.8));
            return { close: 0.85, chestL: s, chestR: s, handR: [0.245 - 0.475 * s, 0.80 - 0.72 * s, 0.05 + 0.20 * s], elbowR: [0.6 - 0.4 * s, -0.4 * s, -1 + 2 * s], handL: [-0.245 + 0.28 * s, 0.80 - 0.63 * s, 0.05 + 0.24 * pull], elbowL: [-0.6, -1.2 * s, -1 + 1.4 * s], twist: -4 * s, view: 10, feel: [['shoulderR', s]] };
        });
    },
    wristBend(t) {
        return change(t, 7.5, (at) => {
            const s = follow(at, [[0, 0], [1.3, 1], [6.2, 1], [7.5, 0]]);
            const pull = s * (0.8 + 0.2 * Math.sin(at * 1.7));
            return { close: 0.85, chestL: s, chestR: s, handR: [0.245 - 0.175 * s, 0.80 - 0.74 * s, 0.05 + 0.42 * s], elbowR: [0.6, -0.8 * s, -1 + s], palmR: [0, 0.95 * pull, -0.32 * pull], handL: [-0.245 + 0.27 * s, 0.80 - 0.655 * s, 0.05 + 0.375 * s], elbowL: [-0.8, -0.7 * s, -1 + s], palmL: [0.55 * s, 0.35 * s, 0.35 * s], view: 48, feel: [['wristR', s]] };
        });
    },
    wristCircle(t) {
        const a = (t / 2.6) * Math.PI * 2;
        const palm = (s) => [s * 0.55 * Math.cos(a), 0.62 * Math.sin(a), 0.45];
        return { close: 0.85, ...both([0.185, -0.03, 0.30], [0.7, -1, -0.5], { chestL: 1, chestR: 1 }), palmL: palm(-1), palmR: palm(1), view: 30, feel: [['wristL', 0.8], ['wristR', 0.8]] };
    },
    backBend(t) {
        const s = onOff(t, 1.9, 2.6, 0.9);
        return { ...both([0.105, -0.235, -0.135], [1, 0.1, -1], { chestL: 1, chestR: 1 }), pitch: -24 * s, neckPitch: -20 * s, hip: [0, 0.922, 0.065 * s], openL: 0.02 * s, openR: 0.02 * s, view: 62, feel: [['low', s]] };
    },
    twist(t) {
        const s = sides(t, 1.7, 2.2, 0.3);
        return { ...both([0.05, 0.03, 0.245], [1, -0.25, 0.1], { chestL: 1, chestR: 1 }), twist: 56 * s, neckYaw: 12 * s, view: 6, feel: [['sideL', Math.abs(s)], ['sideR', Math.abs(s)]] };
    },
    march(t) {
        const a = (t / 1.35) * Math.PI;
        const l = Math.max(0, Math.sin(a));
        const r = Math.max(0, -Math.sin(a));
        const swing = Math.sin(a);
        return {
            hip: [0.022 * swing, 0.925 + 0.012 * Math.abs(swing), 0], footL: [-0.10, 0.33 * l, 0.12 * l], footR: [0.10, 0.33 * r, 0.12 * r], heelL: 0.04 * l, heelR: 0.04 * r,
            chestL: 1, chestR: 1, handL: [-0.215, -0.10 - 0.075 * swing, 0.10 - 0.17 * swing], handR: [0.215, -0.10 + 0.075 * swing, 0.10 + 0.17 * swing], elbowL: [-0.35, -0.6, -1], elbowR: [0.35, -0.6, -1], twist: 7 * swing, view: 34, feel: [['thighL', l], ['thighR', r]],
        };
    },
    squat(t) {
        const s = wave(t, 4.4);
        return { hip: [0, 0.925 - 0.27 * s, -0.17 * s], pitch: 34 * s, neckPitch: -20 * s, footL: [-0.15, 0, 0], footR: [0.15, 0, 0], ...both([0.13, 0.80 + 0.26 * s, 0.05 + 0.45 * s], [0.6, -0.5, -0.6]), view: 52, feel: [['thighL', s], ['thighR', s]] };
    },
    calfRaise(t) {
        const s = follow(t, [[0, 0], [0.9, 1], [2.1, 1], [3.7, 0], [4.1, 0]]);
        return { hip: [0, 0.925 + 0.078 * s, 0.03 * s], heelL: 0.085 * s, heelR: 0.085 * s, handL: [-0.25, 0.80 + 0.075 * s, 0.05], handR: [0.25, 0.80 + 0.075 * s, 0.05], view: 56, feel: [['calfL', s], ['calfR', s]] };
    },
    stand(t) {
        return { hip: [0, 0.925 + breath(t), 0], view: 12 };
    },
};

export const poseAt = (move, t) => ({ ...REST, ...(POSES[move] || POSES.stand)(t) });
