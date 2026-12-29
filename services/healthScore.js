/**
 * healthScore.js — One number from 0 to 100 for a day.
 *
 *   water 25 · workout 25 · movement breaks 20 · sleep 15 · goals 15
 *
 * It uses your own targets. On a day without goals, the other four parts fill the whole 100.
 * This is a simple habit score, not a medical measurement.
 */

const share = (value, target) => (target > 0 ? Math.min(1, Math.max(0, value / target)) : 1);

/** Full marks within one hour of the target; less when it is short or much longer. */
function sleepShare(hours, target) {
    if (hours <= 0) return 0;
    if (hours < target - 1) return hours / (target - 1);
    if (hours <= target + 1) return 1;
    return Math.max(0, 1 - (hours - target - 1) * 0.2);
}

/**
 * @param {{ water, exercise, stretch, sleep }} habits
 * @param {{ water, exercise, stretch, sleep }} targets
 * @param {{ completed: number, total: number }} goals
 */
function calculate(habits, targets, goals) {
    const parts = {
        water: { max: 25, share: share(habits.water, targets.water) },
        exercise: { max: 25, share: share(habits.exercise, targets.exercise) },
        stretch: { max: 20, share: share(habits.stretch, targets.stretch) },
        sleep: { max: 15, share: sleepShare(habits.sleep, targets.sleep) },
    };
    if (goals.total > 0) parts.goals = { max: 15, share: goals.completed / goals.total };

    const list = Object.values(parts);
    const max = list.reduce((sum, part) => sum + part.max, 0);
    const points = list.reduce((sum, part) => sum + part.max * part.share, 0);
    const total = Math.round((points / max) * 100);
    return { total, message: messageFor(total), parts };
}

function messageFor(total) {
    if (total >= 90) return 'A full day. Well done.';
    if (total >= 70) return 'Strong day so far.';
    if (total >= 40) return 'Good progress. Keep going.';
    if (total > 0) return 'You have started.';
    return 'A fresh day. Start with a glass of water.';
}

module.exports = { calculate };
