import { useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Sparkles } from 'lucide-react';
import { History, WeekBars, WeekTable } from '../components/charts';
import { Card, PageHead } from '../components/ui';
import { useApp, useData } from '../lib/hooks';
import { dayLabel, duration, plural } from '../lib/format';

const api = window.api;
const hours = (n) => `${Math.round(n * 10) / 10} h`;

export default function Insights() {
    const [offset, setOffset] = useState(0);
    const [table, setTable] = useState(false);
    const data = useData(() => api.insights.get(offset), [offset]);
    if (!data) return null;

    const { days, totals, targets } = data;
    const title = offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `Week of ${dayLabel(data.first, { day: 'numeric', month: 'long' })}`;
    const nothing = 'No data yet';
    return (
        <>
            <PageHead title={title} note={`${dayLabel(data.first, { day: 'numeric', month: 'short' })} to ${dayLabel(days[6].day, { day: 'numeric', month: 'short' })}`}>
                <button className="button quiet" onClick={() => setTable(!table)}>{table ? 'Show charts' : 'Show numbers'}</button>
                <button className="icon-button" aria-label="Week before" disabled={offset <= -11} onClick={() => setOffset(offset - 1)}><ChevronLeft size={18} /></button>
                <button className="icon-button" aria-label="Week after" disabled={offset === 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={18} /></button>
            </PageHead>
            <Review data={data} title={title} offset={offset} />
            {table ? <Card title="All numbers"><WeekTable days={days} /></Card> : (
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
        </>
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
                    <button className="button small" onClick={copy}><Copy size={14} /> Copy</button>
                    {settings.hasKey
                        ? <button className="button small" disabled={busy} onClick={ask}><Sparkles size={14} /> {busy ? 'Gemini is writing…' : 'Write it with AI'}</button>
                        : <button className="button small quiet" onClick={() => go('settings')}>Set up AI reviews</button>}
                    {data.aiReview && <button className="button small quiet" onClick={() => setPlain(!plain)}>{plain ? 'Show AI review' : 'Show simple review'}</button>}
                    <span>{data.aiReview && !plain ? 'Written by Google Gemini. It can make mistakes.' : settings.hasKey ? 'AI gets only the weekly totals. Your name and goals are never sent.' : 'Made on this computer.'}</span>
                </footer>
            )}
        </section>
    );
}
