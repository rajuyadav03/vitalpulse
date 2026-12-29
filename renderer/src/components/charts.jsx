import { useState } from 'react';
import { dayLabel } from '../lib/format';

/** Seven bars, one for each day. */
export function WeekBars({ title, headline, days, value, format, target, series }) {
    const [active, setActive] = useState(null);
    const values = days.map((day) => (day.future || !day.hasData ? null : value(day)));
    const top = Math.max(target || 0, ...values.map((v) => v || 0)) * 1.08 || 1;
    const shown = active === null ? null : days[active];
    return (
        <section className={`card week-bars ${series}`}>
            <div className="week-head">
                <h2>{title}</h2>
                <p>{shown
                    ? <><strong>{values[active] === null ? 'No data' : format(values[active])}</strong> {dayLabel(shown.day, { weekday: 'short', day: 'numeric', month: 'short' })}</>
                    : headline}</p>
            </div>
            <div className="bars" onPointerLeave={() => setActive(null)}>
                {target ? <div className="target" style={{ bottom: `${(target / top) * 100}%` }}><span>Target {format(target)}</span></div> : null}
                {days.map((day, i) => (
                    <button
                        key={day.day}
                        type="button"
                        className={active === i ? 'bar on' : 'bar'}
                        aria-label={`${dayLabel(day.day, { weekday: 'long' })}: ${values[i] === null ? 'no data' : format(values[i])}`}
                        onPointerEnter={() => setActive(i)}
                        onFocus={() => setActive(i)}
                        onBlur={() => setActive(null)}
                    >
                        <i style={{ height: values[i] ? `max(3px, ${(values[i] / top) * 100}%)` : 0 }} />
                    </button>
                ))}
            </div>
            <div className="bar-days" aria-hidden="true">
                {days.map((day) => <span key={day.day}>{dayLabel(day.day, { weekday: 'short' })}</span>)}
            </div>
        </section>
    );
}

const level = (score) => Math.min(4, Math.floor(score / 20));

/** Twelve weeks of scores. Each column is one week. */
export function History({ days }) {
    const [active, setActive] = useState(null);
    const shown = active === null ? null : days[active];
    return (
        <div className="history">
            <div className="history-grid" onPointerLeave={() => setActive(null)}>
                {days.map((day, i) => {
                    const label = `${dayLabel(day.day, { weekday: 'short', day: 'numeric', month: 'short' })}: ${day.hasData ? `score ${day.score}` : 'no data'}`;
                    if (day.future) return <i key={day.day} className="future" />;
                    return <i key={day.day} role="img" aria-label={label} className={day.hasData ? `l${level(day.score)}` : ''} onPointerEnter={() => setActive(i)} />;
                })}
            </div>
            <div className="history-foot">
                <span>{shown ? <><strong>{shown.hasData ? shown.score : 'No data'}</strong> {dayLabel(shown.day)}</> : `${dayLabel(days[0].day, { day: 'numeric', month: 'short' })} to today`}</span>
                <span className="scale">Lower {[0, 1, 2, 3, 4].map((n) => <i key={n} className={`l${n}`} />)} Higher</span>
            </div>
        </div>
    );
}

/** The same numbers as text, for everyone who prefers a table. */
export function WeekTable({ days }) {
    const cell = (day, text) => (day.hasData ? text : '–');
    return (
        <table className="week-table">
            <thead><tr><th>Day</th><th>Score</th><th>Screen</th><th>Focus</th><th>Sleep</th><th>Water</th><th>Breaks</th></tr></thead>
            <tbody>
                {days.filter((day) => !day.future).map((day) => (
                    <tr key={day.day}>
                        <th>{dayLabel(day.day, { weekday: 'short', day: 'numeric' })}</th>
                        <td>{cell(day, day.score)}</td>
                        <td>{cell(day, `${(day.screenSeconds / 3600).toFixed(1)} h`)}</td>
                        <td>{cell(day, `${day.focusMinutes} min`)}</td>
                        <td>{cell(day, day.habits.sleep ? `${day.habits.sleep} h` : '–')}</td>
                        <td>{cell(day, day.habits.water)}</td>
                        <td>{cell(day, `${day.breaksDone} of ${day.breaksDone + day.breaksSkipped}`)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
