import { useState } from 'react';
import { Check, Dumbbell, Droplet, Flag, Moon, PersonStanding, Trash2 } from 'lucide-react';
import Pulse from '../components/Pulse';
import { Card, Empty, PageHead, Stepper } from '../components/ui';
import { useApp, useData } from '../lib/hooks';
import { clock, dayLabel, duration, momentToTime, plural, short } from '../lib/format';

const api = window.api;

function greeting() {
    const hour = new Date().getHours();
    if (hour < 4) return 'Hello';
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
}

export default function Today() {
    const { profile, live } = useApp();
    const day = useData(() => api.today.get(), [live.day]);
    if (!day) return null;
    return (
        <>
            <PageHead title={`${greeting()}, ${profile.name}`} note={dayLabel(day.day)}>
                <div className="score" title="Water, workouts, breaks, sleep and goals against your own targets">
                    <div><strong>{day.score}</strong><span>of 100</span></div>
                    <p>{day.scoreMessage}{day.streak > 1 && <> {day.streak}-day streak.</>}</p>
                </div>
            </PageHead>
            <BreakCard day={day} />
            <div className="columns">
                <Habits day={day} />
                <div className="stack">
                    <Goals goals={day.goals} />
                    <ComingUp items={live.upcoming} />
                </div>
            </div>
        </>
    );
}

function BreakCard({ day }) {
    const { live, run, go } = useApp();
    const { breaks, focus } = live;
    const [choosing, setChoosing] = useState(false);
    const kind = breaks.kind === 'eye' ? 'eye break' : 'movement break';

    let big = breaks.inSeconds === null ? '' : clock(breaks.inSeconds);
    let note = `until your next ${kind}`;
    if (breaks.state === 'off') { big = 'Breaks are off'; note = 'Turn them on in Settings'; }
    if (breaks.state === 'break') { big = 'Break time'; note = 'Look away from the screen'; }
    if (breaks.state === 'away') note = 'Waiting while you are away';
    if (breaks.state === 'focus') { big = clock(focus.secondsLeft); note = 'of focus left. Breaks wait until you finish.'; }
    if (breaks.state === 'paused') {
        big = 'Paused';
        note = breaks.pausedUntil ? `until ${momentToTime(breaks.pausedUntil)}` : 'until you resume';
    }

    return (
        <section className="card hero">
            <div className="hero-top">
                <div className="hero-main">
                    <strong className={/^\d/.test(big) ? 'big' : 'big words'}>{big}</strong>
                    <span>{note}</span>
                </div>
                <div className="actions">
                    {breaks.state === 'paused' && <button className="button primary" onClick={() => run(api.breaks.resume())}>Resume</button>}
                    {breaks.state === 'off' && <button className="button" onClick={() => go('settings')}>Open Settings</button>}
                    {choosing && ['30', '60', '120'].map((m) => (
                        <button key={m} className="button" onClick={() => { setChoosing(false); run(api.breaks.pause(Number(m))); }}>{m === '30' ? '30 min' : `${m / 60} h`}</button>
                    ))}
                    {choosing && <button className="button quiet" onClick={() => setChoosing(false)}>Cancel</button>}
                    {!choosing && ['counting', 'away', 'focus'].includes(breaks.state) && (
                        <>
                            <button className="button quiet" onClick={() => setChoosing(true)}>Pause</button>
                            <button className="button primary" onClick={() => run(api.breaks.take(breaks.kind))}>Take a break now</button>
                        </>
                    )}
                </div>
            </div>
            <Pulse day={day} />
            <ul className="legend">
                <li><i className="key line" /> {duration(day.screenSeconds)} on screen</li>
                <li><i className="key dot" /> {plural(day.breaksDone, 'break')} taken{day.breaksSkipped > 0 && `, ${day.breaksSkipped} skipped`}</li>
                <li><i className="key block" /> {duration(day.focusMinutes * 60)} of focus</li>
            </ul>
        </section>
    );
}

const HABITS = [
    { id: 'water', name: 'Water', unit: 'glasses', icon: Droplet },
    { id: 'stretch', name: 'Movement', unit: 'breaks', icon: PersonStanding },
    { id: 'exercise', name: 'Workout', unit: 'done', icon: Dumbbell },
];

function Habits({ day }) {
    const { run } = useApp();
    const { habits, targets } = day;
    const setSleep = (hours) => run(api.habits.sleep(hours));
    return (
        <Card title="Habits">
            <ul className="habits">
                {HABITS.map(({ id, name, unit, icon: Icon }) => (
                    <li key={id} className={id}>
                        <Icon size={20} strokeWidth={1.8} />
                        <Progress name={name} text={`${short(habits[id])} of ${short(targets[id])} ${unit}`} share={habits[id] / targets[id]} />
                        <Stepper label={name.toLowerCase()} canRemove={habits[id] > 0} onAdd={() => run(api.habits.add(id))} onRemove={() => run(api.habits.remove(id))} />
                    </li>
                ))}
                <li className="sleep">
                    <Moon size={20} strokeWidth={1.8} />
                    <Progress name="Sleep last night" text={habits.sleep ? `${short(habits.sleep)} of ${short(targets.sleep)} hours` : 'Not added yet'} share={habits.sleep / targets.sleep} />
                    {habits.sleep
                        ? <Stepper label="half an hour of sleep" onAdd={() => setSleep(habits.sleep + 0.5)} onRemove={() => setSleep(habits.sleep - 0.5)} />
                        : <button className="button small" onClick={() => setSleep(targets.sleep)}>Add {short(targets.sleep)} h</button>}
                </li>
            </ul>
        </Card>
    );
}

function Progress({ name, text, share }) {
    return (
        <div className="progress">
            <div><strong>{name}</strong><span>{text}</span></div>
            <div className="track"><i style={{ width: `${Math.min(100, share * 100)}%` }} /></div>
        </div>
    );
}

function Goals({ goals }) {
    const { run } = useApp();
    const [text, setText] = useState('');
    const [important, setImportant] = useState(false);
    const add = async (event) => {
        event.preventDefault();
        if (!text.trim()) return;
        if (await run(api.goals.add(text, important ? 'high' : 'med'))) { setText(''); setImportant(false); }
    };
    const left = goals.filter((g) => !g.completed).length;
    return (
        <Card title="Goals" aside={goals.length > 0 && <span className="aside">{left ? `${left} left` : 'All done'}</span>}>
            <form className="add" onSubmit={add}>
                <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="What do you want to finish today?" aria-label="New goal" />
                <button type="button" className={important ? 'icon-button flag on' : 'icon-button flag'} aria-pressed={important} aria-label="Important" title="Important" onClick={() => setImportant(!important)}><Flag size={16} /></button>
                <button className="button">Add</button>
            </form>
            {goals.length === 0 && <Empty>No goals yet. One or two is plenty. Unfinished goals move to tomorrow.</Empty>}
            <ul className="goals">
                {goals.map((goal) => (
                    <li key={goal.id} className={goal.completed ? 'done' : ''}>
                        <button role="checkbox" aria-checked={Boolean(goal.completed)} aria-label={goal.text} className="check" onClick={() => run(api.goals.done(goal.id, !goal.completed))}>{goal.completed ? <Check size={14} strokeWidth={3} /> : null}</button>
                        <span>{goal.text}</span>
                        {goal.priority === 'high' && !goal.completed && <Flag size={14} className="important" aria-label="Important" />}
                        <button className="icon-button remove" aria-label={`Delete ${goal.text}`} onClick={() => run(api.goals.delete(goal.id))}><Trash2 size={15} /></button>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

function ComingUp({ items }) {
    if (!items.length) return null;
    const today = new Date().toDateString();
    return (
        <Card title="Coming up">
            <ul className="coming">
                {items.slice(0, 3).map((item) => {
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
