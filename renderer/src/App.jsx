import { useEffect, useState } from 'react';
import { AppContext, useData, useLiveSource, useToasts } from './lib/hooks';
import { setClockStyle } from './lib/format';
import TitleBar from './components/TitleBar';
import Nav, { PAGES } from './components/Nav';
import Setup from './pages/Setup';
import Today from './pages/Today';
import Focus from './pages/Focus';
import Insights from './pages/Insights';
import Plan from './pages/Plan';
import Settings from './pages/Settings';

const VIEWS = { today: Today, focus: Focus, insights: Insights, plan: Plan, settings: Settings };

export default function App() {
    const [page, setPage] = useState('today');
    const [info, setInfo] = useState(null);
    const profile = useData(async () => (await window.api.profile.get()) || { setup_done: 0 });
    const settings = useData(() => window.api.settings.get());
    const live = useLiveSource();
    const { toasts, toast, run } = useToasts();

    useEffect(() => { window.api.app.info().then((value) => { setClockStyle(value.hour12); setInfo(value); }); }, []);

    // Ctrl+1 to Ctrl+5 switch pages.
    useEffect(() => {
        const onKey = (event) => {
            const target = (event.ctrlKey || event.metaKey) && !event.altKey && PAGES[Number(event.key) - 1];
            if (target) { event.preventDefault(); setPage(target.id); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    if (!profile || !settings || !live || !info) return <div className="shell"><TitleBar platform={info?.platform} /></div>;

    const ready = profile.setup_done === 1;
    const View = VIEWS[page];
    return (
        <AppContext.Provider value={{ profile, settings, live, info, toast, run, go: setPage }}>
            <div className="shell">
                <TitleBar platform={info.platform} />
                {ready ? (
                    <div className="body">
                        <Nav page={page} go={setPage} />
                        <main className="page" key={page}><View /></main>
                    </div>
                ) : <Setup />}
                <div className="toasts" role="status" aria-live="polite">
                    {toasts.map((t) => <div key={t.id} className={t.bad ? 'toast bad' : 'toast'}>{t.text}</div>)}
                </div>
            </div>
        </AppContext.Provider>
    );
}
