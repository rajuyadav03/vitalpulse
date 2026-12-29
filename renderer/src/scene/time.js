/** Colours of the still sky, from the top to the horizon. The living scenery has its own sky. */
export const SKY = {
    dawn: ['#1d3a61', '#6b86a3', '#f3bd9c'],
    day: ['#17648a', '#54a9bb', '#c3e8e2'],
    dusk: ['#241f52', '#7a4a80', '#f29470'],
    night: ['#040a14', '#07202b', '#0f4540'],
};
/** [place, colour] pairs: the sky, the horizon behind the mountains, and the sky again in the lake. */
export const skyStops = (time) => [[0, 0], [0.36, 1], [0.62, 2], [0.8, 1], [1, 0]].map(([place, i]) => [place, SKY[time][i]]);

/** Scenery that belongs to a moment of the day. */
export function timeOfDay(date = new Date()) {
    const hour = date.getHours() + date.getMinutes() / 60;
    if (hour >= 5 && hour < 8.5) return 'dawn';
    if (hour >= 8.5 && hour < 16.5) return 'day';
    if (hour >= 16.5 && hour < 19.5) return 'dusk';
    return 'night';
}
