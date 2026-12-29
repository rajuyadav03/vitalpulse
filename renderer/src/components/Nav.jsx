import { Activity, BarChart3, CalendarDays, Settings, Timer } from 'lucide-react';
import { useApp } from '../lib/hooks';
import { clock, duration } from '../lib/format';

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
            {PAGES.map(({ id, label, icon: Icon }, i) => (
                <button key={id} className={page === id ? 'nav-item on' : 'nav-item'} aria-current={page === id ? 'page' : undefined} title={`Ctrl+${i + 1}`} onClick={() => go(id)}>
                    <Icon size={18} strokeWidth={1.9} /> {label}
                </button>
            ))}
            {page !== 'today' && <NavStatus live={live} go={go} />}
        </nav>
    );
}

/** The next break stays visible on the other pages. */
function NavStatus({ live, go }) {
    const { breaks, focus } = live;
    let label = 'Next break';
    let value = breaks.inSeconds === null ? '' : duration(Math.max(60, breaks.inSeconds));
    if (focus.state !== 'idle') { label = focus.state === 'paused' ? 'Focus paused' : 'Focus'; value = clock(focus.secondsLeft); }
    else if (breaks.state === 'paused') { label = 'Breaks'; value = 'Paused'; }
    if (!value) return null;
    return (
        <button className="nav-status" onClick={() => go(focus.state !== 'idle' ? 'focus' : 'today')}>
            <span>{label}</span><strong>{value}</strong>
        </button>
    );
}
