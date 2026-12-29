import { useState } from 'react';
import { Mark } from '../components/TitleBar';
import { Switch } from '../components/ui';
import { useApp } from '../lib/hooks';
import { AIMS, LEVELS, WORK } from './Settings';

const RHYTHMS = [
    { id: 'balanced', name: 'Balanced', note: 'Eyes every 20 min, movement every 50 min', set: { eyeEvery: 20, moveEvery: 50 } },
    { id: 'light', name: 'Light', note: 'Eyes every 30 min, movement every 60 min', set: { eyeEvery: 30, moveEvery: 60 } },
    { id: 'deep', name: 'Long work blocks', note: 'Eyes every 45 min, movement every 90 min', set: { eyeEvery: 45, moveEvery: 90 } },
];

export default function Setup() {
    const { settings, run } = useApp();
    const [step, setStep] = useState(1);
    const [form, setForm] = useState({ name: '', wake_time: '07:00', sleep_time: '23:00', work_type: 'desk', goal: 'stay_healthy', workout_level: 'beginner' });
    const [rhythm, setRhythm] = useState('balanced');
    const [startAtLogin, setStartAtLogin] = useState(true);
    const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
    const pick = (key, options) => <select {...field(key)}>{options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>;

    const next = (event) => {
        event.preventDefault();
        if (step === 1) { setStep(2); return; }
        run(window.api.setup.finish(form, {
            ...RHYTHMS.find((r) => r.id === rhythm).set,
            startAtLogin: settings.canStartAtLogin && startAtLogin,
        }));
    };

    return (
        <main className="setup">
            <form className="setup-card" onSubmit={next}>
                <Mark size={44} />
                {step === 1 ? (
                    <>
                        <h1>Work well without wearing yourself out</h1>
                        <p>VitalPulse watches the clock, not you. It reminds you to rest your eyes, move and drink water at the right time.</p>
                        <div className="fields">
                            <label className="full">Your name<input autoFocus required maxLength={60} {...field('name')} /></label>
                            <label>Wake up<input type="time" required {...field('wake_time')} /></label>
                            <label>Go to bed<input type="time" required {...field('sleep_time')} /></label>
                            <label>Work{pick('work_type', WORK)}</label>
                            <label>Aim{pick('goal', AIMS)}</label>
                            <label className="full">Fitness{pick('workout_level', LEVELS)}</label>
                        </div>
                        <button className="button primary large">Next</button>
                    </>
                ) : (
                    <>
                        <h1>How often do you want a break?</h1>
                        <p>You can skip any break, or wait 5 minutes. If you step away from the computer, that counts as a break too.</p>
                        <div className="rhythms" role="radiogroup" aria-label="Breaks">
                            {RHYTHMS.map((r) => (
                                <button key={r.id} type="button" role="radio" aria-checked={rhythm === r.id} className={rhythm === r.id ? 'on' : ''} onClick={() => setRhythm(r.id)}>
                                    <strong>{r.name}</strong><span>{r.note}</span>
                                </button>
                            ))}
                        </div>
                        {settings.canStartAtLogin && <div className="row"><div><strong>Open when the computer starts</strong><span>It opens quietly near the clock</span></div><Switch label="Open when the computer starts" checked={startAtLogin} onChange={setStartAtLogin} /></div>}
                        <div className="actions">
                            <button type="button" className="button quiet" onClick={() => setStep(1)}>Back</button>
                            <button className="button primary large">Start</button>
                        </div>
                    </>
                )}
                <small>Everything stays on this computer.</small>
            </form>
        </main>
    );
}
