import { useEffect, useState } from 'react';
import { AudioLines, CloudRain, Minus, Pause, Play, Plus, Square, Volume2, VolumeX, Waves, Wind } from 'lucide-react';
import Ring from '../components/Ring';
import { Choice, Switch } from '../components/ui';
import { SOUNDS } from '../lib/sound';
import { useApp, useData } from '../lib/hooks';
import { clock, duration, minuteToTime, momentToTime } from '../lib/format';

const api = window.api;
const PRESETS = [25, 45, 60, 90];
const ICONS = { off: VolumeX, rain: CloudRain, ocean: Waves, wind: Wind, brown: AudioLines };

export default function Focus() {
    const { live } = useApp();
    return live.focus.state === 'idle' ? <Start /> : <Running focus={live.focus} />;
}

function Start() {
    const { live, settings, run } = useApp();
    const day = useData(() => api.today.get(), [live.day], 'today');
    const [label, setLabel] = useState('');
    const [minutes, setMinutes] = useState(settings.focusMinutes);
    useEffect(() => { setMinutes(settings.focusMinutes); }, [settings.focusMinutes]);

    const choose = (value) => { const next = Math.min(180, Math.max(5, value)); setMinutes(next); run(api.settings.save({ focusMinutes: next })); };
    const start = (event) => { event.preventDefault(); run(api.focus.start(minutes, label)); };
    const goals = (day?.goals || []).filter((g) => !g.completed).slice(0, 3);
    return (
        <div className="focus">
            <form className="focus-main" onSubmit={start}>
                <h1>One thing at a time</h1>
                <Ring share={minutes / 60} size={264} line={10} className="timer">
                    <button type="button" className="round" aria-label="5 minutes less" onClick={() => choose(minutes - 5)}><Minus size={20} /></button>
                    <span><strong>{minutes}</strong><small>minutes</small></span>
                    <button type="button" className="round" aria-label="5 minutes more" onClick={() => choose(minutes + 5)}><Plus size={20} /></button>
                </Ring>
                <Choice className="on-scene" label="Minutes" value={minutes} onChange={choose} options={PRESETS.map((m) => [m, `${m} min`])} />
                <div className="focus-task">
                    <input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="What will you work on? (optional)" aria-label="Task" />
                    {goals.length > 0 && (
                        <div className="chips on-scene">
                            {goals.map((goal) => <button key={goal.id} type="button" className={label === goal.text ? 'chip on' : 'chip'} onClick={() => setLabel(label === goal.text ? '' : goal.text)}>{goal.text}</button>)}
                        </div>
                    )}
                </div>
                <button className="button primary large"><Play size={18} /> Start focus</button>
            </form>
            <aside className="glass focus-side">
                <SoundPicker />
                <div className="side-row">
                    <span>Small timer on top of other windows</span>
                    <Switch label="Small timer" checked={settings.miniTimer} onChange={(value) => run(api.settings.save({ miniTimer: value }))} />
                </div>
                <h2>Today{day?.focusMinutes > 0 && <em>{duration(day.focusMinutes * 60)}</em>}</h2>
                {day && day.focus.length === 0 && <p>Your finished sessions will be here. Breaks and water reminders wait while you focus.</p>}
                <ul className="sessions">
                    {day?.focus.map((s, i) => (
                        <li key={i}>
                            <time>{minuteToTime(s.start_minute)}</time>
                            <span>{s.label || 'Focus'}</span>
                            <em title={s.completed ? undefined : 'Stopped early'}>{s.minutes} min</em>
                        </li>
                    ))}
                </ul>
            </aside>
        </div>
    );
}

function Running({ focus }) {
    const { run } = useApp();
    const running = focus.state === 'running';
    return (
        <div className="focus running">
            <section className="focus-main">
                <Ring share={1 - focus.secondsLeft / (focus.minutes * 60)} size={344} line={12} className={running ? 'timer violet live' : 'timer violet'}>
                    <span role="timer"><strong>{clock(focus.secondsLeft)}</strong><small>{running ? `until ${momentToTime(Date.now() + focus.secondsLeft * 1000)}` : 'paused'}</small></span>
                </Ring>
                <h1>{focus.label || 'Focus'}</h1>
                <div className="actions on-scene">
                    {running
                        ? <button className="button large" onClick={() => run(api.focus.pause())}><Pause size={18} /> Pause</button>
                        : <button className="button primary large" onClick={() => run(api.focus.resume())}><Play size={18} /> Go on</button>}
                    <button className="button large" onClick={() => run(api.focus.stop())}><Square size={15} /> Stop</button>
                </div>
                <div className="glass focus-sound"><SoundPicker /></div>
            </section>
        </div>
    );
}

/** Choosing a sound plays it at once, also before you start. */
function SoundPicker() {
    const { settings, run, listen } = useApp();
    const { focusSound, soundVolume } = settings;
    const [volume, setVolume] = useState(soundVolume);
    useEffect(() => setVolume(soundVolume), [soundVolume]);
    const pick = (kind) => { listen(kind); run(api.settings.save({ focusSound: kind })); };
    const save = () => { if (volume !== soundVolume) run(api.settings.save({ soundVolume: volume })); };
    return (
        <div className="sound">
            <h2>Sound</h2>
            <div className="sounds" role="radiogroup" aria-label="Background sound">
                {SOUNDS.map(([kind, name]) => {
                    const Icon = ICONS[kind];
                    return <button key={kind} type="button" role="radio" aria-checked={focusSound === kind} className={focusSound === kind ? 'on' : ''} onClick={() => pick(kind)}><Icon size={21} strokeWidth={1.8} /><span>{name}</span></button>;
                })}
            </div>
            {focusSound !== 'off' && (
                <label className="volume"><Volume2 size={17} />
                    <input type="range" min="0" max="100" value={volume} style={{ '--part': `${volume}%` }} aria-label="Volume" onChange={(e) => { setVolume(Number(e.target.value)); listen(focusSound, Number(e.target.value)); }} onPointerUp={save} onBlur={save} onKeyUp={save} />
                </label>
            )}
        </div>
    );
}
