import { Activity, ArrowDownToLine, BarChart3, CalendarDays, Settings, Timer } from 'lucide-react';
import Ring from './Ring';
import { useApp } from '../lib/hooks';

export const PAGES = [
    { id: 'today', label: 'Today', icon: Activity },
    { id: 'focus', label: 'Focus', icon: Timer },
    { id: 'insights', label: 'Insights', icon: BarChart3 },
    { id: 'plan', label: 'Plan', icon: CalendarDays },
    { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Nav({ page, go }) {
    const { live } = useApp();
    return (
        <nav className="nav" aria-label="Pages">
            <i className="nav-light" style={{ '--at': PAGES.findIndex((p) => p.id === page) }} />
            {PAGES.map(({ id, label, icon: Icon }, i) => (
                <button key={id} className={page === id ? 'nav-item on' : 'nav-item'} aria-current={page === id ? 'page' : undefined} title={`Ctrl+${i + 1}`} onClick={() => go(id)}>
                    <Icon size={22} strokeWidth={1.8} /><span>{label}</span>
                </button>
            ))}
            <div className="nav-end">
                {live.update && (
                    <button className="nav-update" title={`Version ${live.update} is ready to download`} onClick={() => window.api.app.openUpdate()}>
                        <ArrowDownToLine size={18} /><span>Update</span>
                    </button>
                )}
                <NavStatus live={live} go={go} page={page} />
            </div>
        </nav>
    );
}

/** The time until the next break, or the focus time, stays visible on the other pages. */
function NavStatus({ live, go, page }) {
    const { breaks, focus } = live;
    const inFocus = focus.state !== 'idle';
    if (page === (inFocus ? 'focus' : 'today')) return null;
    if (!inFocus && (breaks.inSeconds === null || breaks.state === 'paused')) return null;
    const minutes = Math.max(1, Math.ceil((inFocus ? focus.secondsLeft : breaks.inSeconds) / 60));
    const share = inFocus ? 1 - focus.secondsLeft / (focus.minutes * 60) : breaks.progress;
    const text = inFocus ? `${minutes} minutes of focus left` : `Next break in ${minutes} minutes`;
    return (
        <button className={inFocus ? 'nav-status focus' : 'nav-status'} title={text} aria-label={text} onClick={() => go(inFocus ? 'focus' : 'today')}>
            <Ring share={share} size={46} line={4}><strong>{minutes}</strong></Ring>
            <span>{inFocus ? 'min focus' : 'min left'}</span>
        </button>
    );
}
