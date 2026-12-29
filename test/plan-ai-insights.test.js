const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanPlan, readPlan, defaultPlan } = require('../services/plan');
const { generatePlan, reviewWeek, AiError } = require('../services/aiService');
const { writeReview, weekTotals, streak } = require('../services/insights');
const { isTime } = require('../services/dates');

const profile = { name: 'Secret Person', age: 24, goal: 'focus', work_type: 'desk', wake_time: '07:00', sleep_time: '23:00', workout_level: 'beginner' };

test('the offline plan has valid times in order, also for night workers and late sleepers', () => {
    for (const [wake, sleep] of [['07:00', '23:00'], ['09:30', '00:30'], ['18:00', '10:00'], ['', '']]) {
        const plan = defaultPlan({ wake_time: wake, sleep_time: sleep });
        assert.ok(plan.items.every((i) => isTime(i.time)), `${wake}-${sleep}`);
        assert.equal(plan.items[0].title, 'Wake up');
        assert.equal(plan.items.at(-1).title, 'Sleep');
        assert.equal(plan.items.at(-2).title, 'Wind down');
        assert.equal(plan.items.length, 10);
    }
});

test('bad plan items are removed and long text is cut', () => {
    const plan = cleanPlan({ items: [{ time: '25:00', title: 'No' }, { time: '08:00', title: '' }, null, { time: '08:00', title: 'x'.repeat(500), type: 'boom' }], tips: 'no' });
    assert.equal(plan.items.length, 1);
    assert.equal(plan.items[0].title.length, 80);
    assert.equal(plan.items[0].type, 'other');
    assert.deepEqual(plan.tips, []);
    assert.equal(cleanPlan({ items: [] }), null);
    assert.equal(cleanPlan('hello'), null);
});

test('a version 1 routine becomes one list without doubles', () => {
    const plan = readPlan({
        dailySchedule: [
            { time: '07:00', activity: 'Wake Up', detail: 'Water', type: 'health', title: '☀️ Rise & Shine' },
            { time: '07:30', activity: 'Breakfast', detail: 'Protein', type: 'meal' },
            { time: '08:30', title: '💪 Workout', type: 'workout' },
        ],
        mealSchedule: [{ time: '07:30', name: 'Breakfast', suggestion: 'Oats' }, { time: '12:00', name: 'Lunch', suggestion: 'Dal' }],
        workoutTime: '08:30', napTime: '14:00', sleepRoutine: { windDownTime: '22:00' }, dietTips: ['Drink water'], workoutPlan: ['Walk'],
    }, '07:00');
    assert.deepEqual(plan.items.map((i) => `${i.time} ${i.title}`), ['07:00 Wake Up', '07:30 Breakfast', '08:30 Workout', '12:00 Lunch', '14:00 Short rest', '22:00 Wind down']);
    assert.equal(plan.items[1].detail, 'Oats');
    assert.deepEqual([plan.tips, plan.workout], [['Drink water'], ['Walk']]);
});

const answer = (data, extra = {}) => ({ candidates: [{ content: { parts: [{ text: typeof data === 'string' ? data : JSON.stringify(data) }] }, ...extra }] });
function fakeFetch(...replies) {
    const calls = [];
    const fetch = async (url, options) => {
        calls.push({ url, options });
        const reply = replies[Math.min(calls.length, replies.length) - 1];
        if (reply instanceof Error) throw reply;
        const [status, body] = reply;
        return { status, ok: status === 200, json: async () => { if (body === undefined) throw new Error('not json'); return body; } };
    };
    return { fetch, calls };
}
const items = ['07:00', '08:00', '13:00', '20:00', '23:00'].map((time) => ({ time, title: 'Thing', detail: 'Do it', type: 'meal' }));
const good = { summary: 'Good', items, workout: [], tips: [] };
const options = (fetch) => ({ key: 'KEY-123', model: 'gemini-3.5-flash-lite', fetch });

test('AI plan: key is in the header, and the name is never sent', async () => {
    const { fetch, calls } = fakeFetch([200, answer(good)]);
    const plan = await generatePlan(profile, options(fetch));
    assert.equal(plan.source, 'ai');
    assert.equal(calls[0].options.headers['x-goog-api-key'], 'KEY-123');
    assert.ok(!calls[0].url.includes('KEY-123'));
    assert.ok(!calls[0].options.body.includes('Secret Person'));
});

test('AI plan: tries again without the schema only when the schema is refused', async () => {
    const refused = fakeFetch([400, { error: { message: 'Unknown name "responseJsonSchema"' } }], [200, answer('```json\n' + JSON.stringify(good) + '\n```')]);
    assert.equal((await generatePlan(profile, options(refused.fetch))).items.length, 5);
    assert.equal(refused.calls.length, 2);
    const other = fakeFetch([400, { error: { message: 'API key not valid. Please pass a valid API key.' } }]);
    await assert.rejects(generatePlan(profile, options(other.fetch)), /not valid/);
    assert.equal(other.calls.length, 1);
});

test('AI failures always give a clear reason', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' });
    const cases = [
        [[404, {}], /no longer available/], [[429, {}], /limit/], [[403, {}], /not allowed/], [[503, undefined], /problem right now/],
        [[200, answer('{"summary": "cut', { finishReason: 'MAX_TOKENS' })], /cut off/], [[200, answer('hello')], /could not be read/],
        [[200, {}], /empty/], [[200, answer({ items: [] })], /not complete/], [timeout, /too long/], [new Error('offline'), /internet/],
    ];
    for (const [reply, expected] of cases) {
        await assert.rejects(generatePlan(profile, options(fakeFetch(reply).fetch)), (err) => err instanceof AiError && expected.test(err.message), String(expected));
    }
});

test('AI review is checked too', async () => {
    const ok = await reviewWeek({}, options(fakeFetch([200, answer({ headline: 'Nice', points: ['a', 5, ''], tryNext: 'Walk' })]).fetch));
    assert.deepEqual(ok, { headline: 'Nice', points: ['a'], tryNext: 'Walk' });
    await assert.rejects(reviewWeek({}, options(fakeFetch([200, answer({ headline: 'Nice' })]).fetch)), /not complete/);
});

const day = (over = {}) => ({ day: '2026-12-30', hasData: true, score: 60, screenSeconds: 18000, focusMinutes: 60, breaksDone: 6, breaksSkipped: 2, goalsDone: 1, habits: { water: 2, exercise: 1, stretch: 2, sleep: 7.5 }, ...over });
const empty = day({ hasData: false, score: 0, screenSeconds: 0, focusMinutes: 0, breaksDone: 0, breaksSkipped: 0, habits: { water: 0, exercise: 0, stretch: 0, sleep: 0 } });
const targets = { water: 8, exercise: 1, stretch: 4, sleep: 8 };

test('empty days do not pull the averages down', () => {
    const totals = weekTotals([day(), day({ score: 80 }), empty, empty]);
    assert.equal(totals.averageScore, 70);
    assert.equal(totals.averageScreenHours, 5);
    assert.equal(totals.daysWithData, 2);
    assert.equal(weekTotals([empty]).averageScore, null);
});

test('the offline review names the best day and the weakest habit', () => {
    const review = writeReview([day({ day: '2026-12-28' }), day({ day: '2026-12-29', score: 90 })], [day({ score: 50 }), day({ score: 50 })], targets);
    assert.match(review.headline, /up 25 points/);
    assert.match(review.points[0], /Tuesday.*90/);
    assert.match(review.points[1], /12 of 16 breaks \(75%\)/);
    assert.match(review.tryNext, /Water/);
    assert.match(writeReview([day(), empty], [], targets).headline, /Not enough/);
    assert.ok(!JSON.stringify(writeReview([day(), day()], [empty], targets)).match(/NaN|null|undefined|Infinity/));
});

test('the tip never says you skip many breaks when you take most of them', () => {
    const fine = { water: 8, exercise: 1, stretch: 4, sleep: 8 };
    const tip = (breaksDone, breaksSkipped) => writeReview([day({ habits: fine, breaksDone, breaksSkipped }), day({ habits: fine, breaksDone, breaksSkipped })], [], targets).tryNext;
    assert.doesNotMatch(tip(8, 2), /skip many/);
    assert.match(tip(3, 7), /skip many/);
});

test('streak counts back from today, or from yesterday when today is still empty', () => {
    assert.equal(streak(['2026-12-30', '2026-12-29', '2026-12-27'], '2026-12-30'), 2);
    assert.equal(streak(['2026-12-29', '2026-12-28'], '2026-12-30'), 2);
    assert.equal(streak(['2026-12-28'], '2026-12-30'), 0);
    assert.equal(streak([], '2026-12-30'), 0);
});

/* ─────────── What helps you ─────────── */

const { whatHelps, painCount } = require('../services/insights');
const helpDay = (mood, changes = {}) => ({ mood, hurts: [], screenSeconds: 0, breaksDone: 0, breaksSkipped: 0, ...changes, habits: { water: 0, exercise: 0, stretch: 0, sleep: 0, ...changes.habits } });
const helpTargets = { water: 8, exercise: 1, stretch: 4, sleep: 8 };

test('what helps you stays quiet until there are enough answers', () => {
    const days = Array.from({ length: 7 }, () => helpDay(4)).concat(Array.from({ length: 9 }, () => helpDay(null)));
    assert.deepEqual(whatHelps(days, helpTargets), { missing: 3, found: [] });
});

test('what helps you finds a clear difference and ignores a small one', () => {
    const good = Array.from({ length: 6 }, (_, i) => helpDay(4 + (i % 2), { habits: { sleep: 7.5, water: i % 2 ? 8 : 2 } }));
    const hard = Array.from({ length: 6 }, (_, i) => helpDay(2 + (i % 2), { habits: { sleep: 5.5, water: i % 2 ? 8 : 2 } }));
    const { found } = whatHelps([...good, ...hard], helpTargets);
    assert.equal(found[0].id, 'sleep');
    assert.deepEqual([found[0].better, found[0].worse, found[0].days, found[0].otherDays], [4.5, 2.5, 6, 6]);
    assert.ok(found.length <= 3);

    const same = Array.from({ length: 12 }, (_, i) => helpDay(3, { habits: { sleep: i % 2 ? 8 : 5 } }));
    assert.deepEqual(whatHelps(same, helpTargets).found, []);
});

test('too few days on one side are not compared', () => {
    const days = [...Array.from({ length: 9 }, () => helpDay(2, { habits: { sleep: 5 } })), ...Array.from({ length: 3 }, () => helpDay(5, { habits: { sleep: 8 } }))];
    assert.deepEqual(whatHelps(days, helpTargets).found, []);
});

test('pain is counted, the most common first', () => {
    assert.deepEqual(painCount([{ hurts: ['neck'] }, { hurts: ['eyes', 'neck'] }, { hurts: [] }]), [{ area: 'neck', times: 2 }, { area: 'eyes', times: 1 }]);
});
