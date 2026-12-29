import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppContext, useCalm, useData, useLiveSource, useToasts } from './lib/hooks';
import { setClockStyle } from './lib/format';
import { createPlayer } from './lib/sound';
import Scene, { useSceneTime } from './scene/Scene';
import { PAGES as CAMERAS } from './scene/camera';
import TitleBar from './components/TitleBar';
import Nav, { PAGES } from './components/Nav';
import Setup from './pages/Setup';
import Today from './pages/Today';
import Focus from './pages/Focus';
import Insights from './pages/Insights';
import Plan from './pages/Plan';
import Settings from './pages/Settings';

const VIEWS = { today: Today, focus: Focus, insights: Insights, plan: Plan, settings: Settings };
const NAV = 88;
const BAR = 40;

const WEATHER = { rain: { rain: 1 }, ocean: { waves: 1 }, wind: { wind: 1 }, brown: { dim: 0.25 } };

/** The scenery behind everything. Only the part that is not covered is drawn. */
function Backdrop({ view, sound, settings }) {
    const time = useSceneTime(settings.scene);
    const [area, setArea] = useState({ width: window.innerWidth, height: window.innerHeight, sheet: null, start: null });

    useLayoutEffect(() => {
        const page = document.querySelector('.page');
        const measure = () => {
            const sheet = page?.querySelector('.sheet');
            const next = {
                width: window.innerWidth,
                height: window.innerHeight,
                sheet: sheet ? Math.max(BAR, BAR + sheet.offsetTop - page.scrollTop) : null,
                start: sheet ? BAR + sheet.offsetTop : null,
            };
            document.documentElement.style.setProperty('--sheet-top', sheet ? `${next.sheet}px` : '100vh');
            setArea((old) => (Object.keys(next).every((key) => old[key] === next[key]) ? old : next));
        };
        measure();
        window.addEventListener('resize', measure);
        page?.addEventListener('scroll', measure, { passive: true });
        // A page can need a moment for its data, so its sheet can come later.
        const watcher = new MutationObserver(measure);
        if (page) watcher.observe(page, { childList: true });
        return () => { window.removeEventListener('resize', measure); page?.removeEventListener('scroll', measure); watcher.disconnect(); };
    }, [view]);

    const { width, height, sheet, start } = area;
    const parts = sheet === null ? undefined : [[0, 0, NAV, height], [NAV, 0, width - NAV, sheet + 48]];
    const open = view === 'setup' || view === 'focus' || view === 'running';
    return (
        <>
            <Scene time={time} camera={CAMERAS[view](start ?? height * 0.45)} windows={open ? undefined : parts} motion={settings.motion} front={open ? 1 : 0} dim={view === 'running' ? 0.22 : 0} {...WEATHER[sound]} />
            <div className={`shade ${time}${open ? ' open' : ''}`} />
            <i className="gutter" />
        </>
    );
}

/** Background sound while you focus, and for a few seconds when you try one. */
function useSound(live, settings) {
    const player = useRef(null);
    const [trial, setTrial] = useState(null);
    const listen = useCallback((kind, volume) => setTrial({ kind, volume }), []);
    useEffect(() => {
        if (!trial) return undefined;
        const timer = setTimeout(() => setTrial(null), 9000);
        return () => clearTimeout(timer);
    }, [trial]);

    const running = live?.focus.state === 'running';
    const kind = trial?.kind || (running && settings?.focusSound) || 'off';
    const volume = trial?.volume ?? settings?.soundVolume ?? 50;
    useEffect(() => {
        if (kind === 'off' && !player.current) return;
        player.current ??= createPlayer();
        player.current.play(kind, volume);
    }, [kind, volume]);
    return { sound: kind, listen };
}

export default function App() {
    const [place, setPlace] = useState({ page: 'today', part: null });
    const [info, setInfo] = useState(null);
    const profile = useData(async () => (await window.api.profile.get()) || { setup_done: 0 });
    const settings = useData(() => window.api.settings.get());
    const live = useLiveSource();
    const { toasts, toast, run } = useToasts();
    const { sound, listen } = useSound(live, settings);
    const go = useCallback((page, part = null) => setPlace({ page, part }), []);
    useCalm(settings?.motion ?? true);

    useEffect(() => { window.api.app.info().then((value) => { setClockStyle(value.hour12); setInfo(value); }); }, []);

    // Ctrl+1 to Ctrl+5 switch pages.
    useEffect(() => {
        const onKey = (event) => {
            const target = (event.ctrlKey || event.metaKey) && !event.altKey && PAGES[Number(event.key) - 1];
            if (target) { event.preventDefault(); go(target.id); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [go]);

    if (!profile || !settings || !live || !info) return <div className="shell"><TitleBar platform={info?.platform} /></div>;

    const ready = profile.setup_done === 1;
    const { page, part } = place;
    const View = VIEWS[page];
    const view = !ready ? 'setup' : page === 'focus' && live.focus.state !== 'idle' ? 'running' : page;
    return (
        <AppContext.Provider value={{ profile, settings, live, info, toast, run, go, part, listen }}>
            <div className={ready ? 'shell' : 'shell new'}>
                <Backdrop view={view} sound={sound} settings={settings} />
                <TitleBar platform={info.platform} />
                {ready ? (
                    <>
                        <Nav page={page} go={go} />
                        <main className="page" key={page}><View /></main>
                    </>
                ) : <Setup />}
                <div className="toasts" role="status" aria-live="polite">
                    {toasts.map((t) => <div key={t.id} className={t.bad ? 'toast bad' : 'toast'}>{t.text}</div>)}
                </div>
            </div>
        </AppContext.Provider>
    );
}
