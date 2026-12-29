/**
 * skeleton.js — Turns a pose (a few angles and hand positions) into the joints of a body.
 * x is to the right on the screen, y is up, z is towards you. The person is about 1.75 high.
 */

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a, n) => [a[0] * n, a[1] * n, a[2] * n];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const size = (a) => Math.hypot(...a);
const unit = (a) => times(a, 1 / (size(a) || 1));
const between = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);

/* Matrices are three rows. */
const turn = (m, p) => m.map((row) => dot(row, p));
const join = (a, b) => a.map((row) => [0, 1, 2].map((c) => row[0] * b[0][c] + row[1] * b[1][c] + row[2] * b[2][c]));
const back = (m) => [0, 1, 2].map((c) => [m[0][c], m[1][c], m[2][c]]);
const DEG = Math.PI / 180;

/** pitch: forward, yaw: to the side like "no", roll: ear to the shoulder. All in degrees. */
function rotation(pitch, yaw, roll) {
    const [a, b, c] = [pitch * DEG, yaw * DEG, -roll * DEG];
    const x = [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
    const y = [[Math.cos(b), 0, Math.sin(b)], [0, 1, 0], [-Math.sin(b), 0, Math.cos(b)]];
    const z = [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]];
    return join(y, join(z, x));
}

/** Two bones that reach a point: where is the joint in the middle? `side` says to which side it bends. */
function reachTo(from, to, first, second, side) {
    const line = sub(to, from);
    const far = Math.min(first + second - 0.003, Math.max(Math.abs(first - second) + 0.02, size(line)));
    const along = unit(line);
    const part = (first * first - second * second + far * far) / (2 * far);
    const out = unit(sub(side, times(along, dot(side, along))));
    const middle = add(add(from, times(along, part)), times(out, Math.sqrt(Math.max(0, first * first - part * part))));
    return { middle, end: add(from, times(along, far)) };
}

export const REST = {
    hip: [0, 0.925, 0],
    turn: 0,                                    // whole body, degrees
    pitch: 0, twist: 0, lean: 0,                // the back
    neckPitch: 0, neckYaw: 0, neckRoll: 0, chin: 0,
    liftL: 0, liftR: 0, openL: 0, openR: 0,     // shoulders up and back
    handL: [-0.245, 0.80, 0.05], handR: [0.245, 0.80, 0.05],
    chestL: 0, chestR: 0,                       // 1: the hand position belongs to the chest and moves with it
    elbowL: [-0.6, 0, -1], elbowR: [0.6, 0, -1],
    palmL: [0, 0, 0], palmR: [0, 0, 0],         // direction of the hand, or zeros to follow the arm
    footL: [-0.105, 0, 0], footR: [0.105, 0, 0],
    heelL: 0, heelR: 0,
    feel: [],                                   // where you feel it: [name, strength]
    view: 0,                                    // seen from the side, degrees
    height: 1,                                  // how much room is needed above the head
    close: 0,                                   // 1: a closer look at the upper body
};

/** The same pose with left and right changed. */
export function mirror(pose) {
    const flip = (p) => [-p[0], p[1], p[2]];
    const next = { ...pose };
    for (const name of ['lift', 'open', 'heel', 'chest']) [next[`${name}L`], next[`${name}R`]] = [pose[`${name}R`], pose[`${name}L`]];
    for (const name of ['hand', 'elbow', 'palm', 'foot']) [next[`${name}L`], next[`${name}R`]] = [flip(pose[`${name}R`]), flip(pose[`${name}L`])];
    for (const name of ['turn', 'twist', 'lean', 'neckYaw', 'neckRoll']) next[name] = -pose[name];
    next.hip = flip(pose.hip);
    next.feel = pose.feel.map(([name, power]) => [name.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')), power]);
    return next;
}

/** A pose between two others, for a soft change from one stretch to the next. */
export function blend(a, b, t) {
    const next = {};
    for (const key of Object.keys(REST)) {
        if (key === 'feel') next.feel = t < 0.5 ? a.feel.map(([n, p]) => [n, p * (1 - t * 2)]) : b.feel.map(([n, p]) => [n, p * (t * 2 - 1)]);
        else next[key] = Array.isArray(REST[key]) ? between(a[key], b[key], t) : a[key] + (b[key] - a[key]) * t;
    }
    return next;
}

export function buildBody(pose) {
    const pelvis = rotation(0, pose.turn, 0);
    const half = rotation(pose.pitch / 2, pose.twist / 2, pose.lean / 2);
    const waist = join(pelvis, half);
    const chest = join(waist, half);
    const waistAt = add(pose.hip, turn(waist, [0, 0.125, 0]));
    const chestAt = add(add(waistAt, turn(waist, [0, 0.085, 0])), turn(chest, [0, 0.115, 0]));
    const neckAt = add(chestAt, turn(chest, [0, 0.165, -0.008]));
    const bend = rotation(pose.neckPitch / 2, pose.neckYaw / 2, pose.neckRoll / 2);
    const neck = join(chest, bend);
    const head = join(neck, bend);
    const skull = add(neckAt, turn(neck, [0, 0.062, 0.012 + pose.chin]));
    const headAt = add(skull, turn(head, [0, 0.112, 0.008]));

    const arm = (side, s) => {
        const shoulder = add(chestAt, turn(chest, [s * 0.172, 0.112 + pose[`lift${side}`], -pose[`open${side}`]]));
        const own = pose[`hand${side}`];
        const target = between(own, add(chestAt, turn(chest, own)), pose[`chest${side}`]);
        const pole = between(pose[`elbow${side}`], turn(chest, pose[`elbow${side}`]), pose[`chest${side}`]);
        const { middle: elbow, end: wrist } = reachTo(shoulder, target, 0.27, 0.245, pole);
        const forward = unit(sub(wrist, elbow));
        const palm = pose[`palm${side}`];
        const strength = Math.min(1, size(palm));
        const direction = unit(add(times(forward, 1 - strength), palm));
        return { shoulder, elbow, wrist, tip: add(wrist, times(direction, 0.105)) };
    };
    const leg = (side, s) => {
        const top = add(pose.hip, turn(pelvis, [s * 0.088, -0.03, 0]));
        const foot = pose[`foot${side}`];
        const heel = pose[`heel${side}`];
        const ankle = add(foot, [0, 0.082 + heel, heel * 0.35 - 0.012]);
        const { middle: knee, end } = reachTo(top, ankle, 0.42, 0.40, [s * 0.22, 0, 1]);
        const level = end[1] - ankle[1];
        return { top, knee, ankle: end, heel: add(foot, [0, 0.036 + heel + level, heel * 0.4 - 0.05]), toe: add(foot, [s * 0.02, 0.03 + Math.max(0, level), 0.135]) };
    };
    const armL = arm('L', -1);
    const armR = arm('R', 1);
    const legL = leg('L', -1);
    const legR = leg('R', 1);
    const onChest = (x, y, z) => add(chestAt, turn(chest, [x, y, z]));
    const onWaist = (x, y, z) => add(waistAt, turn(waist, [x, y, z]));

    const places = {
        neckL: between(skull, armL.shoulder, 0.32), neckR: between(skull, armR.shoulder, 0.32), neckBack: add(skull, turn(neck, [0, -0.01, -0.055])),
        shoulderL: armL.shoulder, shoulderR: armR.shoulder,
        topL: onChest(-0.095, 0.175, -0.02), topR: onChest(0.095, 0.175, -0.02),
        chestL: onChest(-0.09, 0.07, 0.10), chestR: onChest(0.09, 0.07, 0.10),
        sideL: onWaist(-0.13, 0.07, 0), sideR: onWaist(0.13, 0.07, 0), low: onWaist(0, -0.02, -0.09),
        wristL: between(armL.elbow, armL.wrist, 0.72), wristR: between(armR.elbow, armR.wrist, 0.72),
        thighL: between(legL.top, legL.knee, 0.55), thighR: between(legR.top, legR.knee, 0.55),
        calfL: between(legL.knee, legL.ankle, 0.38), calfR: between(legR.knee, legR.ankle, 0.38),
    };
    return {
        parts: { pelvis: [pose.hip, back(pelvis)], waist: [waistAt, back(waist)], chest: [chestAt, back(chest)], head: [headAt, back(head)] },
        neck: [neckAt, skull],
        armL, armR, legL, legR,
        feel: pose.feel.map(([name, power]) => ({ at: places[name], power, small: /neck|wrist|top/.test(name) })),
    };
}
