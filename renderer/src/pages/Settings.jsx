import { useEffect, useRef, useState } from 'react';
import { BellRing, Bot, Database, Eye, Palette, PersonStanding, Target, UserRound, X } from 'lucide-react';
import { Card, Choice, ConfirmButton, Page, Stepper, Switch } from '../components/ui';
import { AREAS } from '../lib/areas';
import { useApp, useData } from '../lib/hooks';
import { short, showTime } from '../lib/format';

const api = window.api;

export const AIMS = [['stay_healthy', 'Stay healthy'], ['focus', 'Better focus'], ['weight_loss', 'Lose weight'], ['gain', 'Build muscle']];
export const WORK = [['desk', 'Desk job'], ['freelancer', 'Freelance or remote'], ['student', 'Student'], ['active', 'On my feet']];
const LEVELS = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced'], ['athlete', 'Athlete']];

const PARTS = [
    ['breaks', 'Breaks', Eye], ['body', 'Your body', PersonStanding], ['reminders', 'Reminders', BellRing], ['look', 'Look', Palette],
    ['targets', 'Daily targets', Target], ['you', 'About you', UserRound], ['ai', 'AI', Bot], ['data', 'App and data', Database],
];

function Row({ title, note, children }) {
    return <div className="row"><div><strong>{title}</strong>{note && <span>{note}</span>}</div>{children}</div>;
}

function Select({ value, options, onChange, label }) {
    const known = options.some(([id]) => id === value);
    return (
        <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
            {!known && <option value={value}>{value}</option>}
            {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
        </select>
    );
}

const every = (...list) => [...list.map((m) => [m, `Every ${m} min`]), [0, 'Off']];

export default function Settings() {
    const { info, part } = useApp();
    const [shown, setShown] = useState(part || 'breaks');
    const box = useRef(null);
    const open = (id) => box.current.querySelector(`#part-${id}`).scrollIntoView({ behavior: 'smooth' });
    useEffect(() => { if (part) open(part); }, [part]);

    // The list on the left follows the scrolling.
    useEffect(() => {
        const page = box.current.closest('.page');
        const follow = () => {
            const line = page.getBoundingClientRect().top + 140;
            const atEnd = page.scrollTop + page.clientHeight >= page.scrollHeight - 4;
            const parts = [...box.current.querySelectorAll('.card')];
            const current = atEnd ? parts.at(-1) : parts.filter((card) => card.getBoundingClientRect().top <= line).at(-1) || parts[0];
            setShown(current.id.replace('part-', ''));
        };
        page.addEventListener('scroll', follow, { passive: true });
        return () => page.removeEventListener('scroll', follow);
    }, []);

    return (
        <Page title="Settings" note="Every change is saved at once.">
            <div className="settings" ref={box}>
                <nav className="settings-nav" aria-label="Settings">
                    {PARTS.map(([id, name, Icon]) => <button key={id} className={shown === id ? 'on' : ''} onClick={() => open(id)}><Icon size={17} strokeWidth={1.9} /> {name}</button>)}
                </nav>
                <div className="stack">
                    <Breaks />
                    <Body />
                    <Reminders />
                    <Look />
                    <Targets />
                    <Profile />
                    <Ai />
                    <Data />
                    <p className="about">VitalPulse {info.version}. A helper for good habits, not a medical device. Ask a doctor about pain or health problems.</p>
                </div>
            </div>
        </Page>
    );
}

/** Saves one setting. Numbers come from a list as text. */
function useSave() {
    const { settings, run } = useApp();
    return {
        settings,
        set: (key) => (value) => run(api.settings.save({ [key]: value })),
        setNumber: (key) => (value) => run(api.settings.save({ [key]: Number(value) })),
    };
}

function Breaks() {
    const { settings, set, setNumber } = useSave();
    const { ignoredApps } = settings;
    return (
        <Card title="Breaks" id="part-breaks">
            <Row title="Remind me to take breaks" note="Only counts the time when you really use the computer"><Switch label="Breaks" checked={settings.breaksOn} onChange={set('breaksOn')} /></Row>
            {settings.breaksOn && (
                <>
                    <Row title="Eye breaks" note="Look far away and let your eyes relax">
                        <Select label="Eye breaks" value={settings.eyeEvery} options={every(15, 20, 30, 45, 60)} onChange={setNumber('eyeEvery')} />
                        {settings.eyeEvery > 0 && <Select label="Eye break length" value={settings.eyeSeconds} options={[[20, '20 seconds'], [30, '30 seconds'], [60, '1 minute']]} onChange={setNumber('eyeSeconds')} />}
                    </Row>
                    <Row title="Movement breaks" note="Easy stretches beside your desk">
                        <Select label="Movement breaks" value={settings.moveEvery} options={every(30, 40, 50, 60, 90, 120)} onChange={setNumber('moveEvery')} />
                        {settings.moveEvery > 0 && <Select label="Movement break length" value={settings.moveSeconds} options={[[60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes']]} onChange={setNumber('moveSeconds')} />}
                    </Row>
                    <Row title="How breaks look" note="A small card asks first, so you can always skip or wait 5 minutes">
                        <Choice label="How breaks look" value={settings.breakStyle} options={[['full', 'Whole screen'], ['card', 'Small card']]} onChange={set('breakStyle')} />
                    </Row>
                    <Row title="Sound when a break ends"><Switch label="Sound" checked={settings.sound} onChange={set('sound')} /></Row>
                    {settings.canSeeCalls && (
                        <>
                            <Row title="Wait while I am in a call" note="Sees that an app uses the microphone or camera. It never listens."><Switch label="Wait in calls" checked={settings.waitInCalls} onChange={set('waitInCalls')} /></Row>
                            <Row title="Wait in full screen" note="For films, games and presentations"><Switch label="Wait in full screen" checked={settings.waitInFullScreen} onChange={set('waitInFullScreen')} /></Row>
                            {settings.waitInCalls && ignoredApps.length > 0 && (
                                <Row title="Never wait for" note="These apps always use the microphone">
                                    <div className="chips">{ignoredApps.map((name) => <button key={name} className="chip" title="Remove" onClick={() => set('ignoredApps')(ignoredApps.filter((other) => other !== name))}>{name} <X size={14} /></button>)}</div>
                                </Row>
                            )}
                        </>
                    )}
                </>
            )}
        </Card>
    );
}

function Body() {
    const { settings, set } = useSave();
    const toggle = (id) => set('areas')(settings.areas.includes(id) ? settings.areas.filter((other) => other !== id) : [...settings.areas, id]);
    return (
        <Card title="Your body" id="part-body">
            <p className="hint">Your stretches fit what you choose here. If you say in the evening that something hurts, that comes first.</p>
            <div className="chips">
                {AREAS.filter(({ id }) => !['eyes', 'water'].includes(id)).map(({ id, name, icon: Icon }) => (
                    <button key={id} className={settings.areas.includes(id) ? 'chip on' : 'chip'} aria-pressed={settings.areas.includes(id)} onClick={() => toggle(id)}><Icon size={16} /> {name}</button>
                ))}
            </div>
        </Card>
    );
}

const EVENING = ['16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00'];

function Reminders() {
    const { settings, set, setNumber } = useSave();
    return (
        <Card title="Reminders" id="part-reminders">
            <Row title="Water" note="Based on your time at the screen"><Select label="Water" value={settings.waterEvery} options={every(45, 60, 90, 120)} onChange={setNumber('waterEvery')} /></Row>
            {settings.breaksOn && (
                <>
                    <Row title="Blink" note="A tiny hint at the top of the screen, for dry eyes"><Select label="Blink" value={settings.blinkEvery} options={every(5, 10, 15, 20)} onChange={setNumber('blinkEvery')} /></Row>
                    <Row title="Sit tall" note="A tiny hint to drop your shoulders and sit up"><Select label="Sit tall" value={settings.postureEvery} options={every(15, 25, 40, 60)} onChange={setNumber('postureEvery')} /></Row>
                </>
            )}
            <Row title="Plan reminders" note="Meals, workout and a calm evening from your plan"><Switch label="Plan reminders" checked={settings.planReminders} onChange={set('planReminders')} /></Row>
            <Row title="How was your day?" note="One question in the evening, to find out what is good for you">
                <Select label="Evening question" value={settings.checkInAt} options={[...EVENING.map((time) => [time, `At ${showTime(time)}`]), ['', 'Never']]} onChange={set('checkInAt')} />
            </Row>
        </Card>
    );
}

function Look() {
    const { settings, set } = useSave();
    return (
        <Card title="Look" id="part-look">
            <Row title="Colours"><Choice label="Colours" value={settings.theme} options={[['system', 'Same as computer'], ['light', 'Light'], ['dark', 'Dark']]} onChange={set('theme')} /></Row>
            <Row title="Scenery" note="By itself it follows the time of day">
                <Select label="Scenery" value={settings.scene} options={[['auto', 'Follow the day'], ['dawn', 'Sunrise'], ['day', 'Daylight'], ['dusk', 'Sunset'], ['night', 'Northern lights']]} onChange={set('scene')} />
            </Row>
            <Row title="Moving pictures" note="Turn this off for a calm screen or a slow computer"><Switch label="Moving pictures" checked={settings.motion} onChange={set('motion')} /></Row>
        </Card>
    );
}

const TARGETS = [['water', 'Water', 'glasses', 1, 30], ['stretch', 'Movement', 'breaks', 1, 30], ['exercise', 'Workouts', 'a day', 1, 5], ['sleep', 'Sleep', 'hours', 4, 12]];

function Targets() {
    const { run } = useApp();
    const day = useData(() => api.today.get(), [], 'today');
    return (
        <Card title="Daily targets" id="part-targets">
            {day && TARGETS.map(([id, name, unit, min, max]) => {
                const step = id === 'sleep' ? 0.5 : 1;
                const value = day.targets[id];
                const change = (by) => run(api.habits.target(id, Math.min(max, value + by)));
                return (
                    <Row key={id} title={name}>
                        <Stepper label={`${name.toLowerCase()} target`} value={`${short(value)} ${unit}`} canRemove={value - step >= min} onAdd={() => change(step)} onRemove={() => change(-step)} />
                    </Row>
                );
            })}
        </Card>
    );
}

function Profile() {
    const { profile, run } = useApp();
    const [form, setForm] = useState(profile);
    useEffect(() => setForm(profile), [profile]);
    const field = (key) => ({ value: form[key] ?? '', onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
    const { id, created_at, setup_done, ...editable } = form;
    const save = (event) => {
        event.preventDefault();
        const filled = Object.fromEntries(Object.entries(editable).filter(([key, value]) => value !== null || ['age', 'height_cm', 'weight_kg'].includes(key)));
        run(api.profile.save(filled), 'Saved');
    };
    const pick = (key, options) => (
        <select {...field(key)}>{!options.some(([o]) => o === form[key]) && <option value="" disabled>Choose</option>}{options.map(([o, text]) => <option key={o} value={o}>{text}</option>)}</select>
    );
    return (
        <Card title="About you" id="part-you">
            <p className="hint">All of this is optional. It is only used for the greeting and for your plan.</p>
            <form className="fields" onSubmit={save}>
                <label>Name<input maxLength={60} placeholder="How should we greet you?" {...field('name')} /></label>
                <label>Work{pick('work_type', WORK)}</label>
                <label>Wake up<input type="time" required {...field('wake_time')} /></label>
                <label>Go to bed<input type="time" required {...field('sleep_time')} /></label>
                <label>Aim{pick('goal', AIMS)}</label>
                <label>Fitness{pick('workout_level', LEVELS)}</label>
                <label>Age<input type="number" min="5" max="120" {...field('age')} /></label>
                <label>Height in cm<input type="number" min="50" max="260" step="any" {...field('height_cm')} /></label>
                <label>Weight in kg<input type="number" min="15" max="400" step="any" {...field('weight_kg')} /></label>
                <div className="actions"><button className="button">Save</button></div>
            </form>
        </Card>
    );
}

function Ai() {
    const { settings, run } = useApp();
    const [key, setKey] = useState('');
    const [model, setModel] = useState(settings.aiModel);
    const saveKey = async (event) => {
        event.preventDefault();
        const answer = await run(api.settings.setKey(key), 'Key added');
        if (answer) { setKey(''); await run(api.settings.save({})); }
    };
    const removeKey = async () => { await run(api.settings.setKey('')); run(api.settings.save({}), 'Key removed'); };
    return (
        <Card title="AI (optional)" id="part-ai">
            <p className="hint">With your own Google Gemini key, AI can write your plan and your weekly review. Everything else works without it. You can get a key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>.</p>
            {settings.hasKey ? (
                <Row title="Gemini key" note="Saved and locked by your computer"><ConfirmButton question="Remove the key" onConfirm={removeKey}>Remove</ConfirmButton></Row>
            ) : (
                <form className="add" onSubmit={saveKey}>
                    <input type="password" autoComplete="off" value={key} maxLength={200} placeholder="Paste your Gemini key" aria-label="Gemini key" onChange={(e) => setKey(e.target.value)} />
                    <button className="button" disabled={!key.trim()}>Add key</button>
                </form>
            )}
            <Row title="Model" note="Google retires old models. Change the name here if AI stops working.">
                <input className="model" value={model} aria-label="Model" onChange={(e) => setModel(e.target.value)} onBlur={async () => { if (model !== settings.aiModel) { await run(api.settings.save({ aiModel: model })); setModel((await api.settings.get()).aiModel); } }} />
            </Row>
            <p className="hint">Sent for a plan: age, height, weight, aim, work, fitness, wake and sleep times. Sent for a review: weekly totals. Never sent: your name, goals or reminders. On the free Gemini plan, Google may use what is sent to improve its products.</p>
        </Card>
    );
}

/** People can also change this in Windows or macOS itself, so it is read again when they come back. */
function LoginRow() {
    const { settings, run } = useApp();
    const [on, setOn] = useState(settings.startAtLogin);
    useEffect(() => {
        const look = () => api.settings.get().then((now) => setOn(now.startAtLogin));
        look();
        window.addEventListener('focus', look);
        return () => window.removeEventListener('focus', look);
    }, [settings]);
    return (
        <Row title="Open when the computer starts" note="It opens quietly near the clock">
            <Switch label="Open when the computer starts" checked={on} onChange={(value) => run(api.settings.startAtLogin(value))} />
        </Row>
    );
}

function Data() {
    const { settings, info, live, run, toast } = useApp();
    const [word, setWord] = useState(null);
    const [looking, setLooking] = useState(false);
    const set = (key) => (value) => run(api.settings.save({ [key]: value }));
    const save = async (type) => { const file = await run(api.data.export(type)); if (typeof file === 'string') toast(`Saved to ${file}`); };
    const look = async () => {
        setLooking(true);
        const version = await run(api.app.checkUpdate());
        setLooking(false);
        if (version === true) toast('You have the newest version');
    };
    return (
        <Card title="App and data" id="part-data">
            {settings.canStartAtLogin && <LoginRow />}
            <Row title="Tell me about new versions" note="Asks GitHub once a day. Nothing about you is sent.">
                {live.update
                    ? <button className="button primary" onClick={() => api.app.openUpdate()}>Get version {live.update}</button>
                    : <button className="button quiet" disabled={looking} onClick={look}>{looking ? 'Looking…' : 'Look now'}</button>}
                <Switch label="Tell me about new versions" checked={settings.checkUpdates} onChange={set('checkUpdates')} />
            </Row>
            <Row title="Close VitalPulse" note="The X button only hides the window"><button className="button" onClick={() => api.app.quit()}>Quit the app</button></Row>
            <Row title="Everything stays on this computer" note={info.dataPath}><button className="button" onClick={() => run(api.data.openFolder())}>Open folder</button></Row>
            <Row title="Save a copy">
                <button className="button" onClick={() => save('habits')}>Habits</button>
                <button className="button" onClick={() => save('goals')}>Goals</button>
                <button className="button" onClick={() => save('all')}>Everything</button>
            </Row>
            <Row title="Delete all my data" note="This cannot be undone. The app starts again as new.">
                {word === null
                    ? <button className="button danger-text" onClick={() => setWord('')}>Delete…</button>
                    : (
                        <span className="confirm">
                            <input autoFocus value={word} placeholder="Type DELETE" aria-label="Type DELETE to confirm" onChange={(e) => setWord(e.target.value)} />
                            <button className="button danger" disabled={word !== 'DELETE'} onClick={() => run(api.data.deleteAll(word))}>Delete</button>
                            <button className="button quiet" onClick={() => setWord(null)}>Cancel</button>
                        </span>
                    )}
            </Row>
        </Card>
    );
}
