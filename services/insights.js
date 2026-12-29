/**
 * insights.js — Turns saved days into a week summary and a short written review.
 * Works fully offline. The AI review gets only the totals from weekTotals().
 */

const { addDays } = require('./dates');

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const round1 = (value) => (value === null ? null : Math.round(value * 10) / 10);

/** Averages over the days that have data. Nothing here names a person, a goal or a task. */
function weekTotals(days) {
    const used = days.filter((day) => day.hasData);
    const slept = used.filter((day) => day.habits.sleep > 0);
    const done = used.reduce((sum, day) => sum + day.breaksDone, 0);
    const skipped = used.reduce((sum, day) => sum + day.breaksSkipped, 0);
    return {
        daysWithData: used.length,
        averageScore: used.length ? Math.round(mean(used.map((d) => d.score))) : null,
        averageScreenHours: round1(mean(used.map((d) => d.screenSeconds / 3600))),
        focusMinutes: used.reduce((sum, d) => sum + d.focusMinutes, 0),
        breaksDone: done,
        breaksSkipped: skipped,
        averageSleepHours: round1(mean(slept.map((d) => d.habits.sleep))),
        averageWaterGlasses: round1(mean(used.map((d) => d.habits.water))),
        workouts: used.reduce((sum, d) => sum + d.habits.exercise, 0),
        goalsDone: used.reduce((sum, d) => sum + d.goalsDone, 0),
    };
}

const dayName = (day) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, 12).toLocaleDateString('en-US', { weekday: 'long' });
};

/** A plain review from simple rules. */
function writeReview(days, previousDays, targets) {
    const now = weekTotals(days);
    const before = weekTotals(previousDays);
    if (now.daysWithData < 2) {
        return {
            headline: 'Not enough days yet',
            points: ['Use VitalPulse for two days or more and your review will appear here.'],
            tryNext: 'Log your water and sleep today. It takes a few seconds.',
        };
    }

    const points = [];
    const best = days.filter((d) => d.hasData).reduce((a, b) => (b.score > a.score ? b : a));
    points.push(`${dayName(best.day)} was your best day, with a score of ${best.score}.`);

    const offered = now.breaksDone + now.breaksSkipped;
    if (offered >= 5) {
        const rate = Math.round((now.breaksDone / offered) * 100);
        points.push(`You took ${now.breaksDone} of ${offered} breaks (${rate}%).`);
    }
    if (now.averageScreenHours >= 0.5) {
        const change = before.daysWithData >= 2 ? round1(now.averageScreenHours - before.averageScreenHours) : 0;
        const compared = Math.abs(change) >= 0.5 ? `, ${Math.abs(change)} h ${change > 0 ? 'more' : 'less'} than the week before` : '';
        points.push(`Screen time was about ${now.averageScreenHours} h a day${compared}.`);
    }
    if (now.averageSleepHours !== null) points.push(`You slept about ${now.averageSleepHours} h a night.`);
    if (now.focusMinutes >= 30) points.push(`You did ${round1(now.focusMinutes / 60)} h of focused work.`);

    // The part furthest from its target is the most useful thing to work on.
    const gaps = [
        { gap: 1 - now.averageWaterGlasses / targets.water, tip: `Water was your weakest habit: ${now.averageWaterGlasses} of ${targets.water} glasses a day. Fill a bottle before you start work.` },
        { gap: 1 - now.workouts / (targets.exercise * now.daysWithData), tip: 'Pick two fixed days for a short workout and add them to your plan.' },
        { gap: offered >= 5 && now.breaksDone / offered < 0.6 ? 1 - now.breaksDone / offered : 0, tip: 'You skip many breaks. Try longer gaps between them in Settings, so the ones you get feel worth taking.' },
        { gap: now.averageSleepHours === null ? 0 : 1 - now.averageSleepHours / targets.sleep, tip: `You sleep ${now.averageSleepHours} h and your target is ${targets.sleep} h. Move your wind-down 20 minutes earlier.` },
    ].sort((a, b) => b.gap - a.gap);

    let headline = 'A steady week';
    if (before.daysWithData >= 2) {
        const change = now.averageScore - before.averageScore;
        if (change >= 5) headline = `Better than the week before, up ${change} points`;
        else if (change <= -5) headline = `A harder week, down ${-change} points`;
        else headline = 'About the same as the week before';
    }
    return {
        headline,
        points: points.slice(0, 4),
        tryNext: gaps[0].gap > 0.1 ? gaps[0].tip : 'You are close to all your targets. Keep the same rhythm next week.',
    };
}

/** Days in a row with something logged. Today does not break the streak until it is over. */
function streak(activeDays, today) {
    const active = new Set(activeDays);
    let day = active.has(today) ? today : addDays(today, -1);
    let count = 0;
    while (active.has(day)) {
        count++;
        day = addDays(day, -1);
    }
    return count;
}

module.exports = { weekTotals, writeReview, streak };
