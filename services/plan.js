/**
 * plan.js — The daily plan: one list of things with a time.
 * Makes the offline plan, checks plans from the AI, and reads plans saved by version 1.
 */

const { isTime, toMinutes, toTime } = require('./dates');

const TYPES = ['wake', 'meal', 'work', 'workout', 'rest', 'sleep', 'other'];
const REMIND = new Set(['meal', 'workout', 'rest', 'sleep']);

const text = (value, max) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const list = (value, max, length = 160) => (Array.isArray(value) ? value.map((v) => text(v, length)).filter(Boolean).slice(0, max) : []);

/** Sort by time, starting from the wake-up time (so 00:30 comes after 23:00). */
function sortFrom(items, wake) {
    const start = isTime(wake) ? toMinutes(wake) : 0;
    const order = (item) => (toMinutes(item.time) - start + 1440) % 1440;
    return [...items].sort((a, b) => order(a) - order(b));
}

/**
 * Check a plan from any source. Bad items are removed.
 * @returns {Object|null} null when there is no usable plan in it
 */
function cleanPlan(raw, { wake, source } = {}) {
    if (!raw || !Array.isArray(raw.items)) return null;
    const items = raw.items
        .filter((item) => item && isTime(item.time) && text(item.title, 80))
        .slice(0, 24)
        .map((item) => {
            const type = TYPES.includes(item.type) ? item.type : 'other';
            return {
                time: item.time,
                title: text(item.title, 80),
                detail: text(item.detail, 240),
                type,
                remind: typeof item.remind === 'boolean' ? item.remind : REMIND.has(type),
            };
        });
    if (!items.length) return null;
    return {
        version: 2,
        source: source || raw.source || 'saved',
        summary: text(raw.summary, 200),
        items: sortFrom(items, wake || items[0].time),
        tips: list(raw.tips, 6),
        workout: list(raw.workout, 10),
    };
}

/** Plans from version 1 kept meals, workout, nap and sleep in separate places. */
function readPlan(raw, wake) {
    if (!raw) return null;
    if (raw.version === 2) return cleanPlan(raw, { wake });

    const typeOf = { health: 'other', workout: 'workout', meal: 'meal', nap: 'rest', sleep: 'sleep' };
    const plain = (value) => text(value, 80).replace(/^[^\p{L}\p{N}]+/u, '');
    const items = (Array.isArray(raw.dailySchedule) ? raw.dailySchedule : []).map((item) => ({
        time: item.time,
        title: plain(item.activity) || plain(item.title),
        detail: item.detail,
        type: typeOf[item.type] || 'other',
    }));
    const add = (time, title, detail, type) => {
        const same = items.find((item) => item.type === type && (item.time === time || type !== 'meal'));
        if (!same) items.push({ time, title, detail, type });
        else if (detail && type === 'meal') same.detail = detail;
    };
    for (const meal of Array.isArray(raw.mealSchedule) ? raw.mealSchedule : []) add(meal.time, plain(meal.name) || 'Meal', meal.suggestion, 'meal');
    if (raw.workoutTime) add(raw.workoutTime, 'Workout', raw.workoutNote, 'workout');
    if (raw.napTime) add(raw.napTime, 'Short rest', `${raw.napDuration || 20} minutes`, 'rest');
    if (raw.sleepRoutine) add(raw.sleepRoutine.windDownTime, 'Wind down', 'Dim the lights and put the screens away', 'sleep');

    return cleanPlan({ items, summary: raw.summary, tips: raw.dietTips, workout: raw.workoutPlan }, { wake, source: 'saved' });
}

const WORKOUTS = {
    beginner: ['5 min easy walk to warm up', '10 min simple exercises: squats, wall push-ups, planks', '5 min stretching'],
    intermediate: ['5 min warm-up', '20 min strength: squats, push-ups, rows', '10 min cardio', '5 min stretching'],
    advanced: ['10 min warm-up', '30 min hard training', '15 min strength circuit', '5 min stretching'],
    athlete: ['10 min warm-up', '40 min training for your sport', '20 min conditioning', '10 min recovery stretching'],
};

const WORKOUT_NOTES = {
    weight_loss: 'Mix brisk cardio with some strength work',
    gain: 'Add a little weight or one more rep each week',
    stay_healthy: 'Mix cardio and strength through the week',
    focus: 'Light movement to clear your head',
};

/** The plan used without AI. It is worked out from the wake and sleep times. */
function defaultPlan(profile = {}) {
    const wake = isTime(profile.wake_time) ? profile.wake_time : '07:00';
    const sleep = isTime(profile.sleep_time) ? profile.sleep_time : '23:00';
    const from = toMinutes(wake);
    const awake = (toMinutes(sleep) - from + 1440) % 1440 || 960;
    const at = (part) => toTime(Math.round((from + awake * part) / 5) * 5);
    const level = WORKOUTS[profile.workout_level] ? profile.workout_level : 'beginner';

    return cleanPlan({
        summary: `Up at ${wake}, in bed by ${sleep}`,
        items: [
            { time: wake, title: 'Wake up', detail: 'Drink a glass of water and get some daylight', type: 'wake' },
            { time: toTime(from + 30), title: 'Breakfast', detail: 'Something with protein: eggs, curd, sprouts or oats', type: 'meal' },
            { time: at(0.1), title: 'Workout', detail: WORKOUT_NOTES[profile.goal] || WORKOUT_NOTES.stay_healthy, type: 'workout' },
            { time: at(0.18), title: 'Deep work', detail: 'Do the hardest task first', type: 'work' },
            { time: at(0.38), title: 'Lunch', detail: 'Half vegetables, plus a protein like dal, paneer, chicken or beans', type: 'meal' },
            { time: at(0.45), title: 'Short rest', detail: '15 to 20 minutes, or a slow walk', type: 'rest' },
            { time: at(0.5), title: 'Second work block', detail: 'Meetings, reviews and smaller tasks', type: 'work' },
            { time: at(0.8), title: 'Dinner', detail: 'Keep it light and finish well before bed', type: 'meal' },
            { time: toTime(toMinutes(sleep) - 45), title: 'Wind down', detail: 'Dim the lights and put the screens away', type: 'sleep' },
            { time: sleep, title: 'Sleep', detail: 'Same time every night helps the most', type: 'sleep', remind: false },
        ],
        tips: [
            'Keep a filled water bottle on your desk',
            'Have some protein in every meal',
            'Stop caffeine about 8 hours before bed',
        ],
        workout: WORKOUTS[level],
    }, { wake, source: 'default' });
}

module.exports = { TYPES, cleanPlan, readPlan, defaultPlan };
