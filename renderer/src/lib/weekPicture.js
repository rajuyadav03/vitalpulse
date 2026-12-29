import { snapshot } from '../scene/engine';
import { timeOfDay } from '../scene/time';
import { dayLabel, duration } from './format';

const SIZE = 1080;
const FONT = '"Instrument Sans Variable", "Segoe UI", sans-serif';
const MINT = '#6fe9c6';

const bump = (p, at, width) => Math.exp(-(((p - at) / width) ** 2) / 2);
const beat = (p) => bump(p, 0.5, 0.045) - 0.24 * bump(p, 0.60, 0.035) - 0.12 * bump(p, 0.41, 0.03) + 0.13 * bump(p, 0.78, 0.07);

/**
 * "My week" as a square picture. Every day is one heartbeat, as tall as its score.
 * It has no name, no goals and no tasks in it, so it is safe to share.
 */
export async function drawWeek({ days, totals }, scene) {
    await Promise.all(['400 30px', '600 60px'].map((font) => document.fonts.load(`${font} ${FONT}`)));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const pen = canvas.getContext('2d');
    const time = scene === 'auto' ? timeOfDay() : scene;
    pen.drawImage(await snapshot(time, { x: 0.55, y: 0.622, left: 0.5, top: 0.565, zoom: 1.5 }, SIZE, SIZE), 0, 0, SIZE, SIZE);

    const shade = pen.createLinearGradient(0, 0, 0, SIZE);
    [[0, 0.62], [0.3, 0.16], [0.5, 0.05], [0.64, 0.5], [1, 0.9]].forEach(([at, dark]) => shade.addColorStop(at, `rgb(5 20 22 / ${dark})`));
    pen.fillStyle = shade;
    pen.fillRect(0, 0, SIZE, SIZE);

    const write = (text, x, y, font, colour = '#fff', align = 'left') => { pen.font = `${font} ${FONT}`; pen.fillStyle = colour; pen.textAlign = align; pen.fillText(text, x, y); };
    const range = `${dayLabel(days[0].day, { day: 'numeric', month: 'short' })} to ${dayLabel(days[6].day, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    write('My week', 72, 142, '600 84px');
    write(range, 74, 194, '400 32px', 'rgb(255 255 255 / 82%)');

    // The average score
    const [x, y, r] = [916, 148, 78];
    pen.lineWidth = 15;
    pen.lineCap = 'round';
    pen.strokeStyle = 'rgb(255 255 255 / 22%)';
    pen.beginPath(); pen.arc(x, y, r, 0, Math.PI * 2); pen.stroke();
    pen.strokeStyle = MINT;
    pen.beginPath(); pen.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, (totals.averageScore || 0) / 100)); pen.stroke();
    write(String(totals.averageScore ?? 0), x, y + 14, '600 58px', '#fff', 'center');
    write('score', x, y + 44, '400 23px', 'rgb(255 255 255 / 82%)', 'center');

    // Seven heartbeats
    const [left, right, base, tall] = [60, SIZE - 60, 630, 205];
    const wide = (right - left) / 7;
    const score = (i) => (days[i].hasData && !days[i].future ? Math.max(6, days[i].score) / 100 : 0);
    const trace = () => {
        pen.beginPath();
        pen.moveTo(0, base);
        for (let px = 0; px <= SIZE; px += 2) {
            const place = (px - left) / wide;
            const i = Math.floor(place);
            pen.lineTo(px, base - (i >= 0 && i < 7 ? beat(place - i) * score(i) * tall : 0));
        }
    };
    pen.lineJoin = 'round';
    pen.globalCompositeOperation = 'lighter';
    for (const [width, colour] of [[26, 'rgb(111 233 198 / 10%)'], [13, 'rgb(111 233 198 / 24%)'], [5, MINT]]) { trace(); pen.lineWidth = width; pen.strokeStyle = colour; pen.stroke(); }
    pen.globalCompositeOperation = 'source-over';
    days.forEach((day, i) => {
        const middle = left + wide * (i + 0.5);
        write(dayLabel(day.day, { weekday: 'short' }), middle, base + 74, '400 28px', 'rgb(255 255 255 / 82%)', 'center');
        if (!score(i)) return;
        const top = base - score(i) * tall - 26;
        pen.fillStyle = 'rgb(5 20 22 / 62%)';
        pen.beginPath(); pen.roundRect(middle - 36, top - 35, 72, 46, 23); pen.fill();
        write(String(day.score), middle, top, '600 31px', '#fff', 'center');
    });

    const facts = [
        [`${totals.breaksDone}`, `${totals.breaksDone === 1 ? 'break' : 'breaks'} taken`],
        [duration(totals.focusMinutes * 60), 'of focus'],
        totals.averageSleepHours === null ? null : [`${totals.averageSleepHours} h`, 'sleep a night'],
        totals.averageWaterGlasses === null ? null : [`${totals.averageWaterGlasses}`, 'glasses of water a day'],
    ].filter(Boolean);
    facts.forEach(([value, name], i) => {
        const at = [72 + (i % 2) * 500, 834 + Math.floor(i / 2) * 104];
        write(value, ...at, '600 54px');
        write(name, at[0], at[1] + 38, '400 28px', 'rgb(255 255 255 / 82%)');
    });
    write('Made with VitalPulse, free break reminders for people at a computer', 72, 1034, '400 25px', 'rgb(255 255 255 / 72%)');
    return canvas.toDataURL('image/png');
}
