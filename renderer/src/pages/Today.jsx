import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Dumbbell, Eye, Flag, Flame, Minus, Moon, Pause, PersonStanding, Play, Plus, Trash2, Wind, X } from 'lucide-react';
import HeartLine from '../components/HeartLine';
import Pulse from '../components/Pulse';
import Ring from '../components/Ring';
import { Faces, HURTS, Hurts, Tomorrow } from '../components/CheckIn';
import { Card, Empty } from '../components/ui';
import { burst } from '../lib/burst';
import { useApp, useCountUp, useData } from '../lib/hooks';
import { brief, clock, dayLabel, duration, momentToTime, plural, short } from '../lib/format';

const api = window.api;

function greeting() {
    const hour = new Date().getHours();
    if (hour < 4) return 'Hello';
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
}

export default function Today() {
    const { live } = useApp();
    const day = useData(() => api.today.get(), [live.day], 'today');
    if (!day) return null;
    return (
        <>
            <Hero day={day} />
            <div className="sheet">
                <div className="wrap">
                    {day.isNew && <Welcome />}
                    <Habits day={day} />
                    <div className="columns wide-left">
                        <div className="stack">
                            <YourDay day={day} />
                            <Feeling day={day} />
                        </div>
                        <div className="stack">
                            <Goals day={day} />
                            <ComingUp items={live.upcoming} />
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}

/* ─────────── The next break ─────────── */

const NEXT = { eye: 'until you rest your eyes', move: 'until you stretch' };

/** What the big text says, and how the heart line looks. */
function now({ breaks, focus }) {
    const left = breaks.inSeconds === null ? '' : clock(breaks.inSeconds);
    const line = { progress: breaks.progress, power: 1, tone: breaks.inSeconds !== null && breaks.inSeconds < 60 ? 'coral' : 'mint' };
    switch (breaks.state) {
        case 'off': return { big: 'Breaks are off', note: 'You can turn them on in Settings.', line: { progress: 1, power: 0.5, tone: 'mint' } };
        case 'break': return { big: 'Break time', note: 'Look away from the screen.', line: { progress: 1, power: 1, tone: 'coral' } };
        case 'focus': return { big: clock(focus.secondsLeft), note: 'of focus left. Breaks wait until you finish.', line: { progress: 1 - focus.secondsLeft / (focus.minutes * 60), power: 0.8, tone: 'violet' } };
        case 'paused': return { big: 'Paused', note: breaks.pausedUntil ? `Breaks come back at ${momentToTime(breaks.pausedUntil)}.` : 'Breaks wait until you resume.', line: { ...line, power: 0.06, tone: 'mint' } };
        case 'busy': return breaks.busy.reason === 'call'
            ? { big: 'In a call', note: `${breaks.busy.app} is using your microphone or camera. Your break waits.`, line: { ...line, power: 0.4, tone: 'violet' } }
            : { big: 'Full screen', note: 'Your break waits until you leave the full-screen app.', line: { ...line, power: 0.4, tone: 'violet' } };
        case 'away': return { big: left, note: `${NEXT[breaks.kind]}. The clock waits while you are away.`, line: { ...line, power: 0.16 } };
        default: return { big: left, note: NEXT[breaks.kind], line };
    }
}

function Hero({ day }) {
    const { profile, live } = useApp();
    const { big, note, line } = now(live);
    return (
        <header className="hero tall">
            <div className="wrap">
                <div className="hero-copy">
                    <p className="hello"><strong>{greeting()}{profile.name && `, ${profile.name}`}</strong> <span>{dayLabel(day.day)}</span></p>
                    <div className={/^\d/.test(big) ? 'big' : 'big words'} role="timer">{big}</div>
                    <p className="hero-note">{note}</p>
                    <BreakButtons />
                </div>
                <Score day={day} />
            </div>
            <div className="heart">
                <HeartLine {...line} />
                <span className={`heart-end ${line.tone}`} aria-hidden="true">{live.breaks.kind === 'eye' ? <Eye size={19} /> : <PersonStanding size={19} />}</span>
            </div>
        </header>
    );
}

function BreakButtons() {
    const { live, settings, run, go } = useApp();
    const { breaks } = live;
    const [choosing, setChoosing] = useState(false);
    const pause = (minutes) => { setChoosing(false); run(api.breaks.pause(minutes)); };

    if (breaks.state === 'break') return null;
    if (choosing) {
        return (
            <div className="hero-actions">
                <span className="wide-only">Pause for</span>
                {[[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [0, 'Until I resume']].map(([minutes, text]) => <button key={text} className="pill" onClick={() => pause(minutes)}>{text}</button>)}
                <button className="pill bare" aria-label="Cancel" onClick={() => setChoosing(false)}><X size={17} /></button>
            </div>
        );
    }
    const kinds = [['eye', 'Eyes', settings.eyeSeconds, Eye], ['move', 'Move', settings.moveSeconds, PersonStanding], ['breathe', 'Breathe', 60, Wind]];
    return (
        <div className="hero-actions">
            {breaks.state === 'paused' && <button className="pill primary" onClick={() => run(api.breaks.resume())}><Play size={16} /> Resume breaks</button>}
            {breaks.state === 'off' && <button className="pill primary" onClick={() => go('settings')}>Open Settings</button>}
            {!['paused', 'off'].includes(breaks.state) && <span>Break now</span>}
            {kinds.map(([kind, name, seconds, Icon]) => (
                <button key={kind} className={breaks.kind === kind && !['paused', 'off'].includes(breaks.state) ? 'pill primary' : 'pill'} onClick={() => run(api.breaks.take(kind))}>
                    <Icon size={17} /> {name} <em>{brief(seconds)}</em>
                </button>
            ))}
            {breaks.state === 'busy' && breaks.busy.app && (
                <button className="pill bare" title="For apps that always use the microphone" onClick={() => run(api.settings.save({ ignoredApps: [...settings.ignoredApps, breaks.busy.app] }), `Breaks no longer wait for ${breaks.busy.app}`)}>Never wait for {breaks.busy.app}</button>
            )}
            {['counting', 'away', 'focus'].includes(breaks.state) && <button className="pill bare" onClick={() => setChoosing(true)}><Pause size={16} /> Pause</button>}
        </div>
    );
}

const PARTS = { water: 'Water', exercise: 'Workout', stretch: 'Movement', sleep: 'Sleep', goals: 'Goals' };

function Score({ day }) {
    const [open, setOpen] = useState(false);
    const shown = Math.round(useCountUp(day.score));
    return (
        <div className="score">
            <button className="score-ring" aria-expanded={open} title="How is this made?" onClick={() => setOpen(!open)}>
                <Ring share={day.score / 100} size={132} line={9} className="mint"><span><strong>{shown}</strong><small>of 100</small></span></Ring>
            </button>
            <p>{day.scoreMessage}</p>
            {day.streak > 1 && <p className="streak"><Flame size={16} /> {day.streak} days in a row</p>}
            {open && (
                <div className="score-parts">
                    <strong>Your day against your own targets</strong>
                    {Object.entries(day.scoreParts).map(([id, part]) => (
                        <div key={id}><span>{PARTS[id]}</span><i className="track"><i style={{ width: `${part.share * 100}%` }} /></i></div>
                    ))}
                    <small>Water and workout count the most. You can change your targets in Settings.</small>
                </div>
            )}
        </div>
    );
}

/** Only on the very first day. */
function Welcome() {
    const { run, settings } = useApp();
    const [closed, setClosed] = useState(false);
    if (closed) return null;
    return (
        <section className="card welcome">
            <div>
                <h2>You are ready. Just work as always.</h2>
                <p>A small card asks before every break, and you can always skip it. Close this window when you want: VitalPulse stays near the clock.</p>
            </div>
            <button className="button primary" onClick={() => run(api.breaks.take('eye'))}><Eye size={17} /> Try a break ({brief(settings.eyeSeconds)})</button>
            <button className="icon-button" aria-label="Close" onClick={() => setClosed(true)}><X size={18} /></button>
        </section>
    );
}

/* ─────────── Habits ─────────── */

/** The water moves for some seconds when it changes, and while the mouse is on it. */
function Liquid({ share }) {
    const [waves, setWaves] = useState(0);
    useEffect(() => setWaves((n) => n + 1), [share]);
    return (
        <span className={waves % 2 ? 'liquid again' : 'liquid'} style={{ '--level': Math.min(1, share) }}>
            {['back', 'front'].map((name) => (
                <svg key={name} className={name} viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 7 Q25 -3 50 7 T100 7 T150 7 T200 7 V100 H0Z" /></svg>
            ))}
        </span>
    );
}

function Habit({ id, name, value, target, unit, icon: Icon, addLabel, onAdd, onRemove }) {
    const gauge = useRef(null);
    const reached = value >= target;
    const before = useRef(reached);
    useEffect(() => {
        if (reached && !before.current) burst(gauge.current);
        before.current = reached;
    }, [reached]);
    return (
        <section className={reached ? `habit ${id} reached` : `habit ${id}`}>
            <span ref={gauge} className="habit-gauge">
                {id === 'water' ? <Liquid share={value / target} /> : <Ring share={value / target} size={64} line={6}><Icon size={24} strokeWidth={1.8} /></Ring>}
                {reached && <i className="habit-check"><Check size={13} strokeWidth={3.4} /></i>}
            </span>
            <div className="habit-text">
                <h3>{name}</h3>
                <p>{value ? <><strong>{short(value)}</strong> of {short(target)}</> : <strong className="none">0</strong>} <span>{unit}</span></p>
            </div>
            <div className="habit-buttons">
                <button className="habit-add" aria-label={addLabel} title={addLabel} onClick={onAdd}><Plus size={20} strokeWidth={2.2} /></button>
                <button className="habit-remove" aria-label={`Take one back: ${name}`} disabled={!value} onClick={onRemove}><Minus size={15} /></button>
            </div>
        </section>
    );
}

function Habits({ day }) {
    const { run } = useApp();
    const { habits, targets } = day;
    const steps = (id) => ({ value: habits[id], target: targets[id], onAdd: () => run(api.habits.add(id)), onRemove: () => run(api.habits.remove(id)) });
    const sleep = (hours) => run(api.habits.sleep(hours));
    return (
        <div className="habits">
            <Habit id="water" name="Water" unit="glasses" addLabel="Add a glass of water" {...steps('water')} />
            <Habit id="stretch" name="Movement" unit="breaks" icon={PersonStanding} addLabel="Add a movement break" {...steps('stretch')} />
            <Habit id="sleep" name="Sleep" unit="hours" icon={Moon} value={habits.sleep} target={targets.sleep}
                addLabel={habits.sleep ? 'Half an hour more' : `Add ${short(targets.sleep)} hours`} onAdd={() => sleep(habits.sleep ? habits.sleep + 0.5 : targets.sleep)} onRemove={() => sleep(habits.sleep - 0.5)} />
            <Habit id="exercise" name="Workout" unit="done" icon={Dumbbell} addLabel="Add a workout" {...steps('exercise')} />
        </div>
    );
}

/* ─────────── The day ─────────── */

function YourDay({ day }) {
    return (
        <Card title="Your day" className="your-day">
            <Pulse day={day} />
            <ul className="legend">
                <li><i className="key line" /> {duration(day.screenSeconds)} on screen</li>
                <li><i className="key dot" /> {plural(day.breaksDone, 'break')} taken{day.breaksSkipped > 0 && `, ${day.breaksSkipped} skipped`}</li>
                <li><i className="key block" /> {duration(day.focusMinutes * 60)} of focus</li>
            </ul>
        </Card>
    );
}

function Goals({ day }) {
    const { settings, live, run, go } = useApp();
    const [text, setText] = useState('');
    const [important, setImportant] = useState(false);
    const { goals, later } = day;
    const add = async (event) => {
        event.preventDefault();
        if (!text.trim()) return;
        if (await run(api.goals.add(text, important ? 'high' : 'med'))) { setText(''); setImportant(false); }
    };
    const done = async (goal, button) => { if (await run(api.goals.done(goal.id, !goal.completed)) && !goal.completed) burst(button, 12); };
    const focusOn = async (goal) => { if (await run(api.focus.start(settings.focusMinutes, goal.text))) go('focus'); };
    const left = goals.filter((g) => !g.completed).length;
    return (
        <Card title="Goals" className="goals-card" aside={goals.length > 0 && <span className="aside">{left ? `${left} left` : 'All done'}</span>}>
            <form className="add" onSubmit={add}>
                <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Add a goal for today" aria-label="New goal" />
                <button type="button" className={important ? 'icon-button flag on' : 'icon-button flag'} aria-pressed={important} aria-label="Important" title="Important" onClick={() => setImportant(!important)}><Flag size={16} /></button>
                <button className="button">Add</button>
            </form>
            {goals.length === 0 && <Empty>One or two is plenty. What you do not finish moves to tomorrow.</Empty>}
            <ul className="goals">
                {goals.map((goal) => (
                    <li key={goal.id} className={goal.completed ? 'done' : ''}>
                        <button role="checkbox" aria-checked={Boolean(goal.completed)} aria-label={goal.text} className="check" onClick={(event) => done(goal, event.currentTarget)}><Check size={14} strokeWidth={3.4} /></button>
                        <span>{goal.text}</span>
                        {goal.priority === 'high' && !goal.completed && <Flag size={14} className="important" aria-label="Important" />}
                        {!goal.completed && live.focus.state === 'idle' && <button className="icon-button extra" aria-label={`Focus on ${goal.text}`} title={`Focus for ${settings.focusMinutes} minutes`} onClick={() => focusOn(goal)}><Play size={15} /></button>}
                        <button className="icon-button extra" aria-label={`Delete ${goal.text}`} title="Delete" onClick={() => run(api.goals.delete(goal.id))}><Trash2 size={15} /></button>
                    </li>
                ))}
            </ul>
            {later.length > 0 && (
                <ul className="goals later" aria-label="For later">
                    {later.map((goal) => (
                        <li key={goal.id}>
                            <em>{dayLabel(goal.date, { weekday: 'short' })}</em><span>{goal.text}</span>
                            <button className="icon-button extra" aria-label={`Delete ${goal.text}`} onClick={() => run(api.goals.delete(goal.id))}><Trash2 size={15} /></button>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

const STRETCHED = ['neck', 'shoulders', 'back', 'wrists'];

function Feeling({ day }) {
    const { run, toast } = useApp();
    const body = HURTS.filter(([id]) => day.hurts.includes(id) && STRETCHED.includes(id)).map(([, name]) => name.toLowerCase());
    const addTomorrow = async (text) => { if (await run(api.goals.tomorrow(text))) toast('Saved for tomorrow. Now you can let it go.'); };
    return (
        <Card title="How does today feel?" className="feeling">
            <Faces value={day.mood} onPick={(mood) => run(api.checkin.save({ mood }))} />
            {day.mood && (
                <div className="feeling-more">
                    <h3>Does anything hurt?</h3>
                    <Hurts value={day.hurts} onChange={(hurts) => run(api.checkin.save({ hurts }))} />
                    {body.length > 0 && <p className="hint">Your next movement breaks start with stretches for your {body.join(' and ')}.</p>}
                    <Tomorrow key={day.later.length} onAdd={addTomorrow} />
                </div>
            )}
        </Card>
    );
}

function ComingUp({ items }) {
    const { go } = useApp();
    const today = new Date().toDateString();
    return (
        <Card title="Coming up" className="coming-card" aside={<button className="link" onClick={() => go('plan')}>Plan <ChevronRight size={15} /></button>}>
            {items.length === 0 && <Empty>Nothing planned. Add a reminder for medicine, a meeting or a call home.</Empty>}
            <ul className="coming">
                {items.slice(0, 4).map((item) => {
                    const at = new Date(item.at);
                    return (
                        <li key={`${item.at}${item.title}`}>
                            <time>{momentToTime(item.at)}</time>
                            <span>{item.title}</span>
                            {at.toDateString() !== today && <em>{at.toLocaleDateString('en-GB', { weekday: 'long' })}</em>}
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}
