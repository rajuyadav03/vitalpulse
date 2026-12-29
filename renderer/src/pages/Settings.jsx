import { useEffect, useState } from 'react';
import { Card, Choice, ConfirmButton, PageHead, Stepper, Switch } from '../components/ui';
import { useApp, useData } from '../lib/hooks';
import { short } from '../lib/format';

const api = window.api;

export const AIMS = [['stay_healthy', 'Stay healthy'], ['focus', 'Better focus'], ['weight_loss', 'Lose weight'], ['gain', 'Build muscle']];
export const WORK = [['desk', 'Desk job'], ['freelancer', 'Freelance or remote'], ['student', 'Student'], ['active', 'On my feet']];
export const LEVELS = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced'], ['athlete', 'Athlete']];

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
    const { settings, info, run } = useApp();
    const set = (key) => (value) => run(api.settings.save({ [key]: value }));
    const setNumber = (key) => (value) => run(api.settings.save({ [key]: Number(value) }));
    return (
        <>
            <PageHead title="Settings" />
            <div className="settings">
                <Card title="Breaks">
                    <Row title="Remind me to take breaks" note="Only counts time when you use the keyboard or mouse">
                        <Switch label="Breaks" checked={settings.breaksOn} onChange={set('breaksOn')} />
                    </Row>
                    {settings.breaksOn && (
                        <>
                            <Row title="Eye breaks" note="Look far away and let your eyes relax">
                                <Select label="Eye breaks" value={settings.eyeEvery} options={every(15, 20, 30, 45, 60)} onChange={setNumber('eyeEvery')} />
                                {settings.eyeEvery > 0 && <Select label="Eye break length" value={settings.eyeSeconds} options={[[20, '20 seconds'], [30, '30 seconds'], [60, '1 minute']]} onChange={setNumber('eyeSeconds')} />}
                            </Row>
                            <Row title="Movement breaks" note="Three easy stretches beside your desk">
                                <Select label="Movement breaks" value={settings.moveEvery} options={every(30, 40, 50, 60, 90, 120)} onChange={setNumber('moveEvery')} />
                                {settings.moveEvery > 0 && <Select label="Movement break length" value={settings.moveSeconds} options={[[60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes']]} onChange={setNumber('moveSeconds')} />}
                            </Row>
                            <Row title="How breaks look" note="A small card asks first, so you can always skip or wait 5 minutes">
                                <Choice label="How breaks look" value={settings.breakStyle} options={[['full', 'Whole screen'], ['card', 'Small card']]} onChange={set('breakStyle')} />
                            </Row>
                            <Row title="Sound when a break ends"><Switch label="Sound" checked={settings.sound} onChange={set('sound')} /></Row>
                        </>
                    )}
                </Card>
                <Card title="Reminders">
                    <Row title="Water" note="Based on time at the screen">
                        <Select label="Water" value={settings.waterEvery} options={every(45, 60, 90, 120)} onChange={setNumber('waterEvery')} />
                    </Row>
                    <Row title="Plan reminders" note="Meals, workout and wind-down from your plan"><Switch label="Plan reminders" checked={settings.planReminders} onChange={set('planReminders')} /></Row>
                </Card>
                <Targets />
                <Profile />
                <Ai />
                <Card title="App">
                    <Row title="Colours">
                        <Choice label="Colours" value={settings.theme} options={[['system', 'Same as computer'], ['light', 'Light'], ['dark', 'Dark']]} onChange={set('theme')} />
                    </Row>
                    {settings.canStartAtLogin && <Row title="Open when the computer starts" note="It opens quietly near the clock"><Switch label="Open when the computer starts" checked={settings.startAtLogin} onChange={set('startAtLogin')} /></Row>}
                    <Row title="Close VitalPulse" note="The X button only hides the window"><button className="button" onClick={() => api.app.quit()}>Quit the app</button></Row>
                </Card>
                <Data path={info.dataPath} />
                <p className="about">VitalPulse {info.version}. A helper for good habits, not a medical device. Ask a doctor about pain or health problems.</p>
            </div>
        </>
    );
}

const TARGETS = [['water', 'Water', 'glasses', 1, 30], ['stretch', 'Movement', 'breaks', 1, 30], ['exercise', 'Workouts', 'a day', 1, 5], ['sleep', 'Sleep', 'hours', 4, 12]];

function Targets() {
    const { run } = useApp();
    const day = useData(() => api.today.get());
    if (!day) return null;
    return (
        <Card title="Daily targets">
            {TARGETS.map(([id, name, unit, min, max]) => {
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
        run(api.profile.save(filled), 'Profile saved');
    };
    const pick = (key, options) => (
        <select {...field(key)}>{!options.some(([o]) => o === form[key]) && <option value="" disabled>Choose</option>}{options.map(([o, text]) => <option key={o} value={o}>{text}</option>)}</select>
    );
    return (
        <Card title="About you">
            <form className="fields" onSubmit={save}>
                <label>Name<input required maxLength={60} {...field('name')} /></label>
                <label>Work{pick('work_type', WORK)}</label>
                <label>Wake up<input type="time" required {...field('wake_time')} /></label>
                <label>Go to bed<input type="time" required {...field('sleep_time')} /></label>
                <label>Aim{pick('goal', AIMS)}</label>
                <label>Fitness{pick('workout_level', LEVELS)}</label>
                <label>Age <em>optional</em><input type="number" min="5" max="120" {...field('age')} /></label>
                <label>Height in cm <em>optional</em><input type="number" min="50" max="260" step="any" {...field('height_cm')} /></label>
                <label>Weight in kg <em>optional</em><input type="number" min="15" max="400" step="any" {...field('weight_kg')} /></label>
                <div className="actions"><p className="hint">To use new times in your plan, make a new plan.</p><button className="button">Save</button></div>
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
        <Card title="AI (optional)">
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

function Data({ path }) {
    const { run, toast } = useApp();
    const [word, setWord] = useState(null);
    const save = async (type) => { const file = await run(api.data.export(type)); if (typeof file === 'string') toast(`Saved to ${file}`); };
    return (
        <Card title="Your data">
            <Row title="Everything stays on this computer" note={path}><button className="button" onClick={() => run(api.data.openFolder())}>Open folder</button></Row>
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
