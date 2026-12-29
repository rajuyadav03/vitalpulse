import { useEffect, useRef } from 'react';
import { everyFrame } from '../lib/frames';
import { useIsCalm } from '../lib/hooks';

const BEAT_WIDTH = 150;   // pixels from one beat to the next
const BEAT_SECONDS = 2.3;

const bump = (p, at, width) => Math.exp(-(((p - at) / width) ** 2) / 2);
/** The shape of one heartbeat, for p from 0 to 1. */
const ecg = (p) => 0.13 * bump(p, 0.2, 0.026) - 0.16 * bump(p, 0.362, 0.010) + bump(p, 0.4, 0.0125) - 0.30 * bump(p, 0.439, 0.012) + 0.24 * bump(p, 0.62, 0.042);
const colourMix = (a, b, t) => a.map((n, i) => Math.round(n + (b[i] - n) * t));

const MINT = [111, 233, 198];
const CORAL = [255, 138, 107];
const VIOLET = [178, 156, 255];

/**
 * The glowing line on the Today page. The bright part grows until the next break.
 * @param {number} progress - 0 to 1
 * @param {number} power - how strong the beats are, 0 to 1
 * @param {'mint'|'coral'|'violet'} tone
 */
export default function HeartLine({ progress, power, tone = 'mint' }) {
    const canvas = useRef(null);
    const goal = useRef({});
    const show = useRef(null);
    const calm = useIsCalm();
    goal.current = { progress, power, colour: { mint: MINT, coral: CORAL, violet: VIOLET }[tone] };

    useEffect(() => {
        const element = canvas.current;
        const pen = element.getContext('2d');
        const now = { progress: goal.current.progress * 0.4, power: 0, colour: goal.current.colour };
        let [width, height, last] = [0, 0, performance.now()];
        const resize = () => {
            const ratio = Math.min(2, window.devicePixelRatio);
            ({ width, height } = element.getBoundingClientRect());
            element.width = Math.round(width * ratio);
            element.height = Math.round(height * ratio);
            pen.setTransform(ratio, 0, 0, ratio, 0, 0);
        };
        const observer = new ResizeObserver(() => { resize(); draw(performance.now()); });

        function draw(time) {
            if (!width) return;
            const base = height * 0.5;
            const size = height * 0.36 * now.power;
            const end = Math.max(18, now.progress * width);
            const clock = calm ? 0.55 : time / 1000 / BEAT_SECONDS;
            const at = (x) => { const age = clock - (end - x) / BEAT_WIDTH; return ecg(age - Math.floor(age)) * size * Math.min(1, Math.max(0, x - 10) / 170); };
            const colour = now.colour.join(' ');
            pen.clearRect(0, 0, width, height);

            // What is left until the break
            pen.setLineDash([1, 9]);
            pen.lineCap = 'round';
            pen.lineWidth = 2.4;
            pen.strokeStyle = 'rgb(255 255 255 / 55%)';
            pen.beginPath();
            pen.moveTo(end + 16, base);
            pen.lineTo(width, base);
            pen.stroke();
            pen.setLineDash([]);

            const trace = (middle, scale, sway) => {
                pen.beginPath();
                for (let x = 0; x <= end; x += 1.5) {
                    const y = middle - at(x) * scale;
                    const moved = sway ? x + Math.sin((y - middle) * 0.35 + time / 420) * sway : x;
                    if (x === 0) pen.moveTo(moved, y); else pen.lineTo(moved, y);
                }
            };
            const fade = (strength) => {
                const paint = pen.createLinearGradient(0, 0, end, 0);
                paint.addColorStop(0, `rgb(${colour} / 0)`);
                paint.addColorStop(Math.min(0.6, 200 / end), `rgb(${colour} / ${strength * 0.75})`);
                paint.addColorStop(1, `rgb(${colour} / ${strength})`);
                return paint;
            };
            pen.lineJoin = 'round';
            // The reflection in the water comes first, then the glow, then the line itself.
            trace(base + height * 0.12, -0.55, 2.2);
            pen.strokeStyle = fade(0.2);
            pen.lineWidth = 3;
            pen.stroke();
            pen.globalCompositeOperation = 'lighter';
            trace(base, 1, 0);
            for (const [wide, strength] of [[16, 0.09], [8, 0.2], [2.6, 1]]) { pen.strokeStyle = fade(strength); pen.lineWidth = wide; pen.stroke(); }

            const y = base - at(end);
            const light = pen.createRadialGradient(end, y, 0, end, y, 26);
            light.addColorStop(0, `rgb(${colour} / 85%)`);
            light.addColorStop(0.25, `rgb(${colour} / 35%)`);
            light.addColorStop(1, `rgb(${colour} / 0)`);
            pen.fillStyle = light;
            pen.fillRect(end - 26, y - 26, 52, 52);
            pen.globalCompositeOperation = 'source-over';
            pen.fillStyle = '#fff';
            pen.beginPath();
            pen.arc(end, y, 4.2, 0, 7);
            pen.fill();
        }

        const move = (time, step) => {
            const want = goal.current;
            now.progress += (want.progress - now.progress) * step;
            now.power += (want.power - now.power) * step;
            now.colour = colourMix(now.colour, want.colour, step);
            draw(time);
        };
        observer.observe(element);
        // Without movement it is drawn again only when a value changes.
        show.current = () => { if (calm) move(0, 1); };
        show.current();
        const rest = calm ? null : everyFrame((time) => { move(time, Math.min(1, Math.max(0, time - last) / 1000 * 2.4)); last = time; }, { restful: true });
        return () => { rest?.(); observer.disconnect(); };
    }, [calm]);
    useEffect(() => { show.current?.(); }, [progress, power, tone]);

    return <canvas ref={canvas} className="heart-line" aria-hidden="true" />;
}
