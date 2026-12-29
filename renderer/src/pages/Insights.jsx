import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, ImageDown, Share2, Sparkles, X } from 'lucide-react';
import { History, WeekBars, WeekTable } from '../components/charts';
import { Face, HURTS, MOODS } from '../components/CheckIn';
import Ring from '../components/Ring';
import { Card, Page } from '../components/ui';
import { drawWeek } from '../lib/weekPicture';
import { useApp, useData } from '../lib/hooks';
import { dayLabel, duration, plural } from '../lib/format';

const api = window.api;
const hours = (n) => `${Math.round(n * 10) / 10} h`;

export default function Insights() {
    const { live } = useApp();
    const [offset, setOffset] = useState(0);
    const [table, setTable] = useState(false);
    const [sharing, setSharing] = useState(false);
    const data = useData(() => api.insights.get(offset), [offset, live.day], offset === 0 ? 'insights' : null);
    if (!data) return null;

    const { days, totals, targets } = data;
    const title = offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `Week of ${dayLabel(data.first, { day: 'numeric', month: 'long' })}`;
    const nothing = 'No data yet';
    const actions = (
        <>
            <button className="button" disabled={totals.daysWithData === 0} onClick={() => setSharing(true)}><Share2 size={16} /> Share my week</button>
            <button className="icon-button" aria-label="Week before" disabled={offset <= -11} onClick={() => setOffset(offset - 1)}><ChevronLeft size={20} /></button>
            <button className="icon-button" aria-label="Week after" disabled={offset === 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={20} /></button>
        </>
    );
    return (
        <Page title={title} note={`${dayLabel(data.first, { day: 'numeric', month: 'short' })} to ${dayLabel(days[6].day, { day: 'numeric', month: 'short' })}`} actions={actions}>
            <Review data={data} title={title} offset={offset} />
            <div className="columns">
                <Felt days={days} pains={data.pains} />
                <Helps helps={data.helps} />
            </div>
            <div className="section-head">
                <h2>Your numbers</h2>
                <button className="link" onClick={() => setTable(!table)}>{table ? 'Show charts' : 'Show as a table'}</button>
            </div>
            {table ? <Card><WeekTable days={days} /></Card> : (
                <div className="chart-grid">
                    <WeekBars series="s-score" title="Score" days={days} value={(d) => d.score} format={(n) => String(Math.round(n))}
                        headline={totals.averageScore === null ? nothing : <><strong>{totals.averageScore}</strong> average</>} />
                    <WeekBars series="s-screen" title="Screen time" days={days} value={(d) => d.screenSeconds / 3600} format={hours}
                        headline={totals.averageScreenHours === null ? nothing : <><strong>{hours(totals.averageScreenHours)}</strong> a day</>} />
                    <WeekBars series="s-focus" title="Focus" days={days} value={(d) => d.focusMinutes} format={(n) => duration(n * 60)}
                        headline={<><strong>{duration(totals.focusMinutes * 60)}</strong> in total</>} />
                    <WeekBars series="s-sleep" title="Sleep" days={days} value={(d) => d.habits.sleep} format={hours} target={targets.sleep}
                        headline={totals.averageSleepHours === null ? nothing : <><strong>{hours(totals.averageSleepHours)}</strong> a night</>} />
                </div>
            )}
            <Card title="Last 12 weeks" aside={data.streak > 0 && <span className="aside">{plural(data.streak, 'day')} in a row</span>}>
                <History days={data.history} />
            </Card>
            {sharing && <Share data={data} close={() => setSharing(false)} />}
        </Page>
    );
}

function Review({ data, title, offset }) {
    const { settings, run, toast, go } = useApp();
    const [busy, setBusy] = useState(false);
    const [plain, setPlain] = useState(false);
    const review = data.aiReview && !plain ? data.aiReview : data.review;
    const enough = data.totals.daysWithData >= 2;

    const ask = async () => {
        setBusy(true);
        const answer = await run(api.insights.review(offset));
        setBusy(false);
        if (answer && !answer.ok) toast(answer.error, true);
        if (answer?.ok) setPlain(false);
    };
    const copy = () => run(api.insights.copy([`${title}: ${review.headline}`, ...review.points.map((p) => `- ${p}`), `Next: ${review.tryNext}`].join('\n')), 'Copied');

    return (
        <section className="card review">
            <div>
                <h2>{review.headline}</h2>
                <ul>{review.points.map((point, i) => <li key={i}>{point}</li>)}</ul>
            </div>
            <div className="try">
                <h3>Try this next</h3>
                <p>{review.tryNext}</p>
            </div>
            {enough && (
                <footer>
                    <button className="button small" onClick={copy}><Copy size={14} /> Copy text</button>
                    {settings.hasKey
                        ? <button className="button small" disabled={busy} onClick={ask}><Sparkles size={14} /> {busy ? 'Gemini is writing…' : 'Write it with AI'}</button>
                        : <button className="button small quiet" onClick={() => go('settings', 'ai')}>Set up AI reviews</button>}
                    {data.aiReview && <button className="button small quiet" onClick={() => setPlain(!plain)}>{plain ? 'Show AI review' : 'Show simple review'}</button>}
                    <span>{data.aiReview && !plain ? 'Written by Google Gemini. It can make mistakes.' : settings.hasKey ? 'AI gets only the weekly totals. Your name and goals are never sent.' : 'Made on this computer.'}</span>
                </footer>
            )}
        </section>
    );
}

function Felt({ days, pains }) {
    const { go } = useApp();
    const answered = days.some((day) => day.mood);
    return (
        <Card title="How you felt">
            <ul className="felt">
                {days.map((day) => (
                    <li key={day.day} title={day.mood ? MOODS[day.mood - 1] : 'No answer'}>
                        {day.mood ? <Face mood={day.mood} size={38} /> : <i className="no-face" />}
                        <span>{dayLabel(day.day, { weekday: 'short' })}</span>
                    </li>
                ))}
            </ul>
            {!answered && <p className="hint">VitalPulse asks once in the evening. You can also answer on the <button className="link" onClick={() => go('today')}>Today page</button>.</p>}
            {pains.length > 0 && (
                <p className="hint">In the last 30 days: {pains.slice(0, 3).map(({ area, times }, i) => <span key={area}>{i > 0 && ', '}<strong>{HURTS.find(([id]) => id === area)?.[1].toLowerCase()}</strong> hurt on {plural(times, 'day')}</span>)}.</p>
            )}
        </Card>
    );
}

/** A pattern in your own days. It says how sure it is, and stays quiet without enough answers. */
function Helps({ helps }) {
    if (helps.missing) {
        return (
            <Card title="What helps you" className="helps">
                <div className="helps-wait">
                    <Ring share={1 - helps.missing / 10} size={74} line={7}><strong>{10 - helps.missing}/10</strong></Ring>
                    <p>Tell VitalPulse how your day felt on {plural(helps.missing, 'more day')}. Then it compares your good and bad days and shows what makes the difference.</p>
                </div>
            </Card>
        );
    }
    if (!helps.found.length) {
        return <Card title="What helps you"><p className="hint">No clear pattern yet. In the last 60 days your breaks, sleep, water and screen time made no big difference to how you felt.</p></Card>;
    }
    return (
        <Card title="What helps you" className="helps">
            <ul>
                {helps.found.map((item) => (
                    <li key={item.id}>
                        <p>You felt better <strong>{item.yes}</strong>.</p>
                        {[[item.better, item.yes, item.days, 'good'], [item.worse, item.no, item.otherDays, '']].map(([value, text, count, tone]) => (
                            <div key={text} className="helps-bar" title={`${plural(count, 'day')} ${text}`}>
                                <i className="track"><i className={tone} style={{ width: `${(value / 5) * 100}%` }} /></i><strong>{value}</strong><span>{plural(count, 'day')}</span>
                            </div>
                        ))}
                    </li>
                ))}
            </ul>
            <p className="hint">From your answers in the last 60 days, on a scale from 1 to 5. It is a pattern, not a proof.</p>
        </Card>
    );
}

function Share({ data, close }) {
    const { settings, run, toast } = useApp();
    const [picture, setPicture] = useState(null);
    const box = useRef(null);
    useEffect(() => {
        let open = true;
        drawWeek(data, settings.scene).then((url) => { if (open) setPicture(url); }).catch(() => { toast('The picture could not be made.', true); close(); });
        box.current.showModal();
        return () => { open = false; };
        // The picture is made once, when the window opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const save = async () => { const file = await run(api.insights.savePicture(picture)); if (typeof file === 'string') toast(`Saved to ${file}`); };
    return (
        <dialog ref={box} className="share" onClose={close} onClick={(event) => { if (event.target === box.current) box.current.close(); }}>
            <div>
                <header><h2>Share my week</h2><button className="icon-button" aria-label="Close" onClick={() => box.current.close()}><X size={18} /></button></header>
                <div className="share-picture">{picture && <img src={picture} alt="Your week with the score of each day" />}</div>
                <p className="hint">Your name, goals and tasks are not in the picture. Nothing is posted: you decide where it goes.</p>
                <div className="actions">
                    <button className="button" disabled={!picture} onClick={save}><ImageDown size={16} /> Save</button>
                    <button className="button primary" disabled={!picture} onClick={() => run(api.insights.copyPicture(picture), 'Picture copied. Paste it anywhere.')}><Copy size={16} /> Copy picture</button>
                </div>
            </div>
        </dialog>
    );
}
