import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { duration, minuteToTime, plural, timeToMinute } from '../lib/format';

const HEIGHT = 132;
const BASE = 86;      // the resting line
const STEP = 20;      // minutes in one heartbeat
const PEAK = 58;

/** The part of the day to show: from an hour before waking to an hour after bedtime. */
function dayRange(wake, sleep, day) {
    const w = timeToMinute(wake);
    const s = timeToMinute(sleep);
    let start = s > w || s < 360 ? w - 60 : 0;
    let end = s > w ? s + 60 : 1440;
    const used = [...day.screen.map((x) => x.slot * 10), ...day.breaks.map((b) => b.minute)];
    if (used.length) {
        start = Math.min(start, ...used);
        end = Math.max(end, ...used.map((m) => m + 10));
    }
    return [Math.max(0, Math.floor(start / 60) * 60), Math.min(1440, Math.ceil(end / 60) * 60)];
}

/** One heartbeat. `size` is 0 (away) to 1 (at the screen the whole time). */
function beat(x, width, size) {
    if (size < 0.04) return `H${(x + width).toFixed(1)}`;
    const up = BASE - PEAK * size;
    const down = BASE + 14 * size;
    const p = (part, y) => `L${(x + width * part).toFixed(1)} ${y.toFixed(1)}`;
    return [p(0.22, BASE), p(0.32, BASE - 5 * size), p(0.42, BASE), p(0.52, up), p(0.64, down), p(0.74, BASE), p(1, BASE)].join(' ');
}

/** The day drawn as a heartbeat: tall beats are screen time, a flat line is time away. */
export default function Pulse({ day }) {
    const box = useRef(null);
    const [width, setWidth] = useState(0);
    const [hover, setHover] = useState(null);

    useLayoutEffect(() => {
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(box.current);
        return () => observer.disconnect();
    }, []);

    const time = new Date();
    const now = time.getHours() * 60 + time.getMinutes();
    const [start, end] = dayRange(day.wake, day.sleep, day);
    const x = (minute) => ((minute - start) / (end - start)) * width;

    const beats = useMemo(() => {
        const list = [];
        for (let m = start; m < end; m += STEP) {
            const seconds = day.screen.filter((s) => s.slot * 10 >= m && s.slot * 10 < m + STEP).reduce((sum, s) => sum + s.seconds, 0);
            list.push({ from: m, seconds });
        }
        return list;
    }, [day, start, end]);

    const nowX = Math.min(width, Math.max(0, x(now)));
    const beatWidth = (STEP / (end - start)) * width;
    const past = beats.filter((b) => b.from <= now);
    const line = `M0 ${BASE} ${past.map((b) => beat(x(b.from), beatWidth, Math.min(1, b.seconds / (STEP * 60)))).join(' ')}`;
    const hours = [];
    const gap = end - start > 900 ? 180 : 120;
    for (let m = Math.ceil(start / gap) * gap; m <= end; m += gap) if (x(m) > 14 && x(m) < width - 14) hours.push(m);

    const onMove = (event) => {
        const left = event.clientX - box.current.getBoundingClientRect().left;
        const index = Math.floor(left / beatWidth);
        setHover(beats[index] && beats[index].from <= now ? index : null);
    };
    const shown = hover === null ? null : beats[hover];
    const shownBreaks = shown ? day.breaks.filter((b) => b.minute >= shown.from && b.minute < shown.from + STEP) : [];

    const summary = `${duration(day.screenSeconds)} on screen, ${plural(day.breaksDone, 'break')} taken, ${day.breaksSkipped} skipped, ${day.focusMinutes} minutes of focus today.`;
    return (
        <div className="pulse" ref={box} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
            {width > 0 && (
                <svg width={width} height={HEIGHT} role="img" aria-label={summary}>
                    {day.focus.map((f, i) => (
                        <rect key={i} className="pulse-focus" x={x(f.start_minute)} y={18} width={Math.max(3, x(f.start_minute + f.minutes) - x(f.start_minute))} height={BASE - 4} rx={4} />
                    ))}
                    {shown && <rect className="pulse-hover" x={x(shown.from)} y={14} width={beatWidth} height={BASE + 4} rx={4} />}
                    <line className="pulse-future" x1={nowX} x2={width} y1={BASE} y2={BASE} />
                    <clipPath id="until-now"><rect x="0" y="0" width={nowX} height={HEIGHT} /></clipPath>
                    <path className="pulse-line" d={line} clipPath="url(#until-now)" />
                    {day.breaks.map((b, i) => (
                        <circle key={i} className={b.done ? 'pulse-break' : 'pulse-break skipped'} cx={x(b.minute)} cy={BASE + 22} r={b.kind === 'move' ? 5 : 3.5} />
                    ))}
                    {now >= start && now <= end && <circle className="pulse-now" cx={nowX} cy={BASE} r={4.5} />}
                    {hours.map((m) => <text key={m} x={x(m)} y={HEIGHT - 3} textAnchor="middle">{minuteToTime(m, true)}</text>)}
                </svg>
            )}
            {shown && (
                <div className="tip" style={{ left: Math.min(width - 110, Math.max(110, x(shown.from) + beatWidth / 2)) }}>
                    <strong>{shown.seconds >= 30 ? `${Math.round(shown.seconds / 60)} min on screen` : 'Away'}</strong>
                    <span>{minuteToTime(shown.from)} to {minuteToTime(shown.from + STEP)}</span>
                    {shownBreaks.map((b, i) => <span key={i}>{b.kind === 'eye' ? 'Eye' : 'Movement'} break {b.done ? 'taken' : 'skipped'}</span>)}
                </div>
            )}
        </div>
    );
}
