/**
 * moves.js — The stretches, and which ones to show in a break.
 * The moving figure for each id is drawn in renderer/src/figure/poses.js.
 */

const MOVES = [
    { id: 'reach', areas: ['shoulders', 'energy'], name: 'Reach up', how: 'Stand up. Breathe in and stretch both arms to the ceiling, then lower them slowly.' },
    { id: 'neckTilt', areas: ['neck'], name: 'Neck tilt', how: 'Drop your ear towards your shoulder and hold. Then change sides.' },
    { id: 'neckTurn', areas: ['neck'], name: 'Look over your shoulder', how: 'Turn your head slowly to one side, then to the other. Keep your shoulders low.' },
    { id: 'chinTuck', areas: ['neck'], name: 'Chin tuck', how: 'Pull your chin straight back, like making a double chin. Hold for 3 seconds, then let go.' },
    { id: 'shoulderRoll', areas: ['shoulders', 'neck'], name: 'Shoulder rolls', how: 'Lift your shoulders, roll them back and let them drop.' },
    { id: 'chestOpen', areas: ['shoulders', 'back'], name: 'Open your chest', how: 'Hold your hands behind your back. Pull your shoulders back and lift your chest.' },
    { id: 'crossArm', areas: ['shoulders'], name: 'Arm across', how: 'Pull one arm across your chest with the other hand. Change arms halfway.' },
    { id: 'wristBend', areas: ['wrists'], name: 'Wrist stretch', how: 'Hold one arm out and gently pull the hand back. Change arms halfway.' },
    { id: 'wristCircle', areas: ['wrists'], name: 'Wrist circles', how: 'Bend your elbows and draw slow circles with both hands.' },
    { id: 'backBend', areas: ['back'], name: 'Lean back', how: 'Put your hands on your lower back. Lean back a little and look up.' },
    { id: 'twist', areas: ['back'], name: 'Gentle twist', how: 'Turn your upper body slowly to one side, then to the other. Your hips stay still.' },
    { id: 'side', areas: ['back', 'energy'], name: 'Side bend', how: 'Raise your arms and lean slowly to one side, then to the other.' },
    { id: 'march', areas: ['energy'], name: 'March on the spot', how: 'Lift one knee, then the other, and swing your arms.' },
    { id: 'squat', areas: ['energy'], name: 'Half squats', how: 'Sit back as if there was a chair behind you, then stand up again. Go slowly.' },
    { id: 'calfRaise', areas: ['energy'], name: 'Calf raises', how: 'Rise up on your toes, wait a moment, then come down slowly.' },
    { id: 'breathe', areas: ['stress'], name: 'Slow breaths', how: 'Breathe in while the light grows and breathe out while it gets smaller.' },
];

const GENERAL = MOVES.filter((move) => move.areas.includes('energy'));

/** How many different stretches fit in a break: about 40 seconds each. */
const stepsFor = (seconds) => Math.min(5, Math.max(1, Math.round(seconds / 40)));

/**
 * Stretches for one break. The areas take turns, so every one you chose is reached.
 * @param {string[]} areas - what bothers you, the most important first
 * @param {number} turn - counts up with every break, so you do not see the same ones again and again
 */
function pickMoves(areas, turn, count) {
    const lists = areas.map((area) => MOVES.filter((move) => move.areas.includes(area))).filter((list) => list.length);
    const chosen = [];
    const add = (list, start) => {
        const next = list.map((_, i) => list[(start + i) % list.length]).find((move) => !chosen.includes(move));
        if (next) chosen.push(next);
    };
    for (let i = 0; i < count * 2 && chosen.length < count && lists.length; i++) {
        const place = turn * count + i;
        add(lists[place % lists.length], Math.floor(place / lists.length));
    }
    // Always get up and move at least once, also when only one small area was chosen.
    if (!chosen.some((move) => GENERAL.includes(move)) && chosen.length >= count && count > 1) chosen.pop();
    for (let i = 0; chosen.length < count && i < GENERAL.length; i++) add(GENERAL, turn + i);
    // Slow breaths are the calm end of a break.
    return chosen.sort((a, b) => (a.id === 'breathe') - (b.id === 'breathe')).map(({ id, name, how }) => ({ id, name, how }));
}

module.exports = { MOVES, pickMoves, stepsFor };
