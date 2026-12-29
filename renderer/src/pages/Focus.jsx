import { useEffect, useState } from 'react';
import { Card, Choice, Empty, PageHead } from '../components/ui';
import { useApp, useData } from '../lib/hooks';
import { clock, duration, minuteToTime } from '../lib/format';

const api = window.api;
const PRESETS = [25, 45, 60, 90];

export default function Focus() {
    const { live, settings, run } = useApp();
    const day = useData(() => api.today.get(), [live.day]);
    const [label, setLabel] = useState('');
    const [minutes, setMinutes] = useState(settings.focusMinutes);
    const { focus } = live;
    const idle = focus.state === 'idle';

    useEffect(() => { setMinutes(settings.focusMinutes); }, [settings.focusMinutes]);

    const choose = (value) => { setMinutes(value); run(api.settings.save({ focusMinutes: value })); };
    const start = (event) => { event.preventDefault(); run(api.focus.start(minutes, label)); };
    const openGoals = (day?.goals || []).filter((g) => !g.completed);
    const presets = PRESETS.includes(minutes) ? PRESETS : [...PRESETS, minutes].sort((a, b) => a - b);

    return (
        <>
            <PageHead title="Focus" note="One task at a time. Breaks and water reminders wait until you finish." />
            <section className={idle ? 'card focus' : 'card focus active'}>
                <div className="focus-time" role="timer">{clock(idle ? minutes * 60 : focus.secondsLeft)}</div>
                {idle ? (
                    <form onSubmit={start}>
                        <Choice label="Minutes" value={minutes} onChange={choose} options={presets.map((m) => [m, `${m} min`])} />
                        <input list="open-goals" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="What will you work on? (optional)" aria-label="Task" />
                        <datalist id="open-goals">{openGoals.map((g) => <option key={g.id} value={g.text} />)}</datalist>
                        <button className="button primary large">Start focus</button>
                    </form>
                ) : (
                    <>
                        <p className="focus-label">{focus.label || 'Focus session'}{focus.state === 'paused' && ', paused'}</p>
                        <div className="track wide"><i style={{ width: `${100 - (focus.secondsLeft / (focus.minutes * 60)) * 100}%` }} /></div>
                        <div className="actions">
                            <button className="button quiet" onClick={() => run(api.focus.stop())}>Stop</button>
                            {focus.state === 'running'
                                ? <button className="button" onClick={() => run(api.focus.pause())}>Pause</button>
                                : <button className="button primary" onClick={() => run(api.focus.resume())}>Resume</button>}
                        </div>
                    </>
                )}
            </section>
            {day && (
                <Card title="Today" aside={day.focusMinutes > 0 && <span className="aside">{duration(day.focusMinutes * 60)}</span>}>
                    {day.focus.length === 0 && <Empty>Your finished sessions will be listed here.</Empty>}
                    <ul className="sessions">
                        {day.focus.map((s, i) => (
                            <li key={i}>
                                <time>{minuteToTime(s.start_minute)}</time>
                                <span>{s.label || 'Focus session'}</span>
                                <em>{s.minutes} min{!s.completed && `, stopped early`}</em>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
        </>
    );
}
