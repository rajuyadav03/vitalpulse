const test = require('node:test');
const assert = require('node:assert/strict');
const { dayKey, addDays, weekStart, toTime, isTime, writesPm } = require('../services/dates');
const { calculate } = require('../services/healthScore');
const { cleanSettings } = require('../services/settingsRules');
const { toCsv } = require('../services/csv');

const targets = { water: 8, exercise: 1, stretch: 4, sleep: 8 };
const none = { water: 0, exercise: 0, stretch: 0, sleep: 0 };

test('the day follows the local clock, not UTC', () => {
    assert.equal(dayKey(new Date(2026, 11, 30, 0, 5)), '2026-12-30');
    assert.equal(dayKey(new Date(2026, 11, 30, 23, 55)), '2026-12-30');
});

test('day and week steps cross months and years', () => {
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2028-03-01', -1), '2028-02-29');
    assert.equal(weekStart('2026-12-30'), '2026-12-28');
    assert.equal(weekStart('2027-01-03'), '2026-12-28');
});

test('times wrap around midnight in both directions', () => {
    assert.equal(toTime(-30), '23:30');
    assert.equal(toTime(1470), '00:30');
    assert.equal(isTime('24:00'), false);
    assert.equal(isTime('7:00'), false);
});

test('times look like on the rest of the computer, also with a strange language name', () => {
    assert.deepEqual(['en-US', 'en-IN', 'en-GB', 'de-DE'].map(writesPm), [true, true, false, false]);
    assert.deepEqual(['en-US@posix', 'C', ''].map(writesPm), [false, false, false]);
});

test('score uses the user\'s own targets', () => {
    const habits = { water: 5, exercise: 1, stretch: 2, sleep: 7 };
    assert.equal(calculate(habits, { water: 5, exercise: 1, stretch: 2, sleep: 7 }, { completed: 0, total: 0 }).total, 100);
    assert.ok(calculate(habits, targets, { completed: 0, total: 0 }).total < 100);
});

test('a day without goals can still reach 100, and an empty day is 0', () => {
    assert.equal(calculate({ water: 8, exercise: 1, stretch: 4, sleep: 8 }, targets, { completed: 0, total: 0 }).total, 100);
    assert.equal(calculate(none, targets, { completed: 0, total: 3 }).total, 0);
});

test('too much sleep scores less, and nothing goes over 100', () => {
    const at = (sleep) => calculate({ water: 99, exercise: 9, stretch: 99, sleep }, targets, { completed: 1, total: 1 }).total;
    assert.equal(at(8), 100);
    assert.ok(at(12) < at(9));
    assert.ok(at(20) >= 0);
});

test('settings outside the limits are corrected and unknown ones are dropped', () => {
    assert.deepEqual(cleanSettings({ eyeEvery: 1, moveEvery: 0, breaksOn: 'yes', hacked: 1, theme: 'pink', focusMinutes: 9999 }),
        { eyeEvery: 5, moveEvery: 0, focusMinutes: 180 });
    assert.deepEqual(cleanSettings({ aiModel: '../../evil?x=' }), {});
    assert.deepEqual(cleanSettings(null), {});
});

test('CSV keeps commas, quotes and new lines in one cell and stops formulas', () => {
    const csv = toCsv([{ text: 'Buy milk, "fresh"\nand eggs', n: -2 }, { text: '=HYPERLINK("x")', n: null }], ['text', 'n']);
    assert.equal(csv, '\uFEFFtext,n\r\n"Buy milk, ""fresh""\nand eggs",-2\r\n"\'=HYPERLINK(""x"")",\r\n');
});
