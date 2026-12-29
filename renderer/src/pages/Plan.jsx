import { useEffect, useState } from 'react';
import { Bell, BellOff, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Card, ConfirmButton, Empty, Page, Switch } from '../components/ui';
import { useApp, useData } from '../lib/hooks';
import { showTime } from '../lib/format';
import { AIMS, WORK } from './Settings';

const api = window.api;
const REPEAT = { daily: 'Every day', weekdays: 'Monday to Friday', weekends: 'Saturday and Sunday' };

export default function Plan() {
    const { settings, run } = useApp();
    const data = useData(() => api.plan.get(), [], 'plan');
    const [draft, setDraft] = useState(null);
    if (!data) return null;
    const { plan, reminders } = data;

    const save = async () => { if (await run(api.plan.save(draft), 'Plan saved')) setDraft(null); };
    const setItem = (index, patch) => setDraft({ ...draft, items: draft.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
    const toggle = (index) => run(api.plan.save({ ...plan, items: plan.items.map((item, i) => (i === index ? { ...item, remind: !item.remind } : item)) }));
    const note = { ai: 'Made with Google Gemini', default: 'Made from your wake and sleep times' }[plan?.source] || plan?.summary;

    const actions = draft ? (
        <>
            <button className="button" onClick={() => setDraft(null)}>Cancel</button>
            <button className="button primary" onClick={save}>Save plan</button>
        </>
    ) : plan && <button className="button" onClick={() => setDraft(structuredClone(plan))}><Pencil size={15} /> Edit</button>;

    return (
        <Page title="Plan" note={note} actions={actions}>
            {plan && !settings.planReminders && !draft && (
                <section className="card banner">
                    <Bell size={22} />
                    <div><h2>Let the plan remind you</h2><p>Meals, workout and a calm evening, at the times below. The bell beside each line turns a single one off.</p></div>
                    <button className="button primary" onClick={() => run(api.settings.save({ planReminders: true }), 'Your plan reminds you now')}>Turn on</button>
                </section>
            )}
            <div className="columns wide-left">
                <Card title="Your day" aside={plan && settings.planReminders && !draft && <button className="link" onClick={() => run(api.settings.save({ planReminders: false }), 'Plan reminders are off')}>Turn reminders off</button>}>
                    {!plan && <Empty>You have no plan yet. Make one on the right.</Empty>}
                    {draft ? (
                        <div className="plan-edit">
                            {draft.items.map((item, i) => (
                                <div key={i} className="plan-row">
                                    <input type="time" required value={item.time} aria-label="Time" onChange={(e) => setItem(i, { time: e.target.value })} />
                                    <div>
                                        <input value={item.title} maxLength={80} placeholder="Title" aria-label="Title" onChange={(e) => setItem(i, { title: e.target.value })} />
                                        <input value={item.detail} maxLength={240} placeholder="Note" aria-label="Note" onChange={(e) => setItem(i, { detail: e.target.value })} />
                                    </div>
                                    <button className="icon-button" aria-label={`Remove ${item.title}`} onClick={() => setDraft({ ...draft, items: draft.items.filter((_, n) => n !== i) })}><Trash2 size={16} /></button>
                                </div>
                            ))}
                            <button className="button small" onClick={() => setDraft({ ...draft, items: [...draft.items, { time: '12:00', title: '', detail: '', type: 'other', remind: true }] })}><Plus size={15} /> Add a row</button>
                        </div>
                    ) : plan && <Timeline items={plan.items} toggle={toggle} remindersOn={settings.planReminders} />}
                </Card>
                <div className="stack">
                    <Reminders reminders={reminders} />
                    <NewPlan plan={plan} facts={data.facts} />
                    {plan && plan.workout.length > 0 && <Card title="Workout"><ol className="steps">{plan.workout.map((step, i) => <li key={i}>{step}</li>)}</ol></Card>}
                    {plan && plan.tips.length > 0 && <Card title="Good to remember"><ul className="tips">{plan.tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul></Card>}
                </div>
            </div>
        </Page>
    );
}

function Timeline({ items, toggle, remindersOn }) {
    const time = new Date();
    const now = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
    // The current item is the last one that has started. Plans can run past midnight.
    const started = items.filter((item) => item.time <= now);
    const current = started.length ? started.reduce((a, b) => (b.time >= a.time ? b : a)) : items.reduce((a, b) => (b.time > a.time ? b : a));
    return (
        <ol className="timeline">
            {items.map((item, i) => (
                <li key={i} className={`${item.type}${item === current ? ' now' : ''}`}>
                    <time>{showTime(item.time)}</time>
                    <div><strong>{item.title}</strong>{item.detail && <span>{item.detail}</span>}</div>
                    {remindersOn && (
                        <button className={item.remind ? 'icon-button on' : 'icon-button'} aria-pressed={item.remind} aria-label={`Remind me: ${item.title}`} title={item.remind ? 'Reminder on' : 'Reminder off'} onClick={() => toggle(i)}>
                            {item.remind ? <Bell size={16} /> : <BellOff size={16} />}
                        </button>
                    )}
                </li>
            ))}
        </ol>
    );
}

/** A plan from a few facts about your day, or from AI when you added a key. */
function NewPlan({ plan, facts }) {
    const { settings, profile, run, toast, go } = useApp();
    const [busy, setBusy] = useState(false);
    const [day, setDay] = useState(profile);
    useEffect(() => setDay(profile), [profile]);
    const field = (key) => ({ value: day[key] ?? '', onChange: (e) => setDay({ ...day, [key]: e.target.value }) });
    const pick = (key, options) => <select {...field(key)}>{options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>;

    const make = async (useAi) => {
        const { wake_time, sleep_time, work_type, goal } = day;
        if (!await run(api.profile.save({ wake_time, sleep_time, work_type, goal }))) return;
        setBusy(true);
        const answer = await run(api.plan.make(useAi));
        setBusy(false);
        if (answer?.ok) toast('Your new plan is ready');
        else if (answer) toast(`${answer.error} Your plan was not changed.`, true);
    };
    return (
        <Card title="Make a plan that fits you">
            <div className="fields">
                <label>Wake up<input type="time" {...field('wake_time')} /></label>
                <label>Go to bed<input type="time" {...field('sleep_time')} /></label>
                <label>Work{pick('work_type', WORK)}</label>
                <label>Aim{pick('goal', AIMS)}</label>
            </div>
            <div className="actions left">
                {plan
                    ? <ConfirmButton question="Replace my plan" onConfirm={() => make(false)}>Make my plan</ConfirmButton>
                    : <button className="button primary" onClick={() => make(false)}>Make my plan</button>}
                {settings.hasKey
                    ? <ConfirmButton question="Replace my plan" onConfirm={() => make(true)}>{busy ? 'Gemini is writing…' : <><Sparkles size={15} /> With AI</>}</ConfirmButton>
                    : <button className="button quiet" onClick={() => go('settings', 'ai')}>Set up AI plans</button>}
            </div>
            <p className="hint">This replaces the plan on the left. Your own reminders stay.</p>
            {settings.hasKey && (
                <details>
                    <summary>What is sent to Google</summary>
                    <p>{Object.entries(facts).map(([key, value]) => `${key.replace('_', ' ')}: ${String(value).replace('_', ' ')}`).join(', ')}. Your name is not sent. On the free Gemini plan, Google may use this to improve its products.</p>
                </details>
            )}
        </Card>
    );
}

const NEW = { name: '', start_time: '10:00', repeat: 'weekdays', notes: '', active: true };

function Reminders({ reminders }) {
    const { run } = useApp();
    const [form, setForm] = useState(null);
    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
    const save = async (event) => {
        event.preventDefault();
        if (await run(api.reminders.save(form), 'Reminder saved')) setForm(null);
    };
    return (
        <Card title="Your reminders" aside={!form && <button className="button small" onClick={() => setForm(NEW)}><Plus size={15} /> Add</button>}>
            {form && (
                <form className="reminder-form" onSubmit={save}>
                    <input autoFocus required value={form.name} maxLength={80} placeholder="Take medicine, stand-up, call home…" aria-label="Reminder" onChange={set('name')} />
                    <div>
                        <input type="time" required value={form.start_time} aria-label="Time" onChange={set('start_time')} />
                        <select value={form.repeat} aria-label="Repeat" onChange={set('repeat')}>{Object.entries(REPEAT).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
                    </div>
                    <input value={form.notes || ''} maxLength={240} placeholder="Note (optional)" aria-label="Note" onChange={set('notes')} />
                    <div className="actions">
                        {form.id && <button type="button" className="button danger-text" onClick={() => { run(api.reminders.delete(form.id), 'Reminder deleted'); setForm(null); }}>Delete</button>}
                        <button type="button" className="button quiet" onClick={() => setForm(null)}>Cancel</button>
                        <button className="button primary">Save</button>
                    </div>
                </form>
            )}
            {!form && reminders.length === 0 && <Empty>Nothing here yet. Add anything you must not forget. In a call it waits until you are done.</Empty>}
            <ul className="reminders">
                {reminders.filter((r) => r.id !== form?.id).map((r) => (
                    <li key={r.id} className={r.active ? '' : 'off'}>
                        <time>{showTime(r.start_time)}</time>
                        <button className="plain" onClick={() => setForm(r)}><strong>{r.name}</strong><span>{REPEAT[r.repeat] || r.repeat}</span></button>
                        <Switch label={`${r.name} on`} checked={Boolean(r.active)} onChange={(active) => run(api.reminders.save({ ...r, active }))} />
                    </li>
                ))}
            </ul>
        </Card>
    );
}
