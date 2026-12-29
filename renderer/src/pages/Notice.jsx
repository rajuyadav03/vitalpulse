import { useEffect, useRef, useState } from 'react';
import { Bell, Check, Droplet, Eye, PersonStanding } from 'lucide-react';
import { EXERCISES, breakProgress } from '../components/Figure';
import { chime, useCountdown } from '../lib/hooks';

const ICONS = { water: Droplet, reminder: Bell, focusDone: Check };
const BUTTONS = {
    breakSoon: [['skip', 'Skip'], ['snooze', 'In 5 min'], ['start', 'Start now']],
    water: [['skip', 'Skip'], ['snooze', 'Later'], ['done', 'I drank it']],
    reminder: [['skip', 'Skip'], ['snooze', 'In 10 min'], ['done', 'Done']],
    focusDone: [['skip', 'Not now'], ['start', 'Take a break']],
    break: [['skip', 'Skip']],
};

/** The small card in the corner of the screen. */
export default function Notice() {
    const [card, setCard] = useState(null);
    useEffect(() => {
        document.body.classList.add('overlay-body');
        window.api.overlay.get().then(setCard);
        return window.api.onOverlay(setCard);
    }, []);
    return card ? <NoticeCard key={card.id} card={card} /> : null;
}

function NoticeCard({ card }) {
    const left = useCountdown(card.endsAt || 0);
    const total = card.total || card.seconds;
    const isBreak = card.type === 'break';
    const played = useRef(false);

    useEffect(() => {
        if (card.type === 'focusDone' && card.sound && !played.current) { played.current = true; chime(); }
    }, [card]);
    useEffect(() => {
        if (isBreak && card.sound && left <= 1.2 && left > 0 && !played.current) { played.current = true; chime(); }
    }, [left, isBreak, card]);

    const Icon = card.kind === 'eye' ? Eye : card.kind === 'move' ? PersonStanding : ICONS[card.type] || Bell;
    const step = isBreak && card.steps.length ? EXERCISES[card.steps[breakProgress(left, total, card.steps.length).index]] : null;
    const title = isBreak ? (step ? step.name : 'Look far away') : card.title;
    const body = isBreak ? (step ? step.how : 'Pick something about 6 metres away and let your eyes relax.') : card.body;
    return (
        <div className="notice" role="alert">
            <div className="notice-icon"><Icon size={22} strokeWidth={1.8} /></div>
            <div className="notice-text"><strong>{title}</strong><span>{body}</span></div>
            {isBreak && <div className="notice-left">{Math.ceil(left)}</div>}
            <div className="actions">
                {BUTTONS[card.type].map(([action, label], i, list) => (
                    <button key={action} className={i === list.length - 1 && !isBreak ? 'button small primary' : 'button small quiet'} onClick={() => window.api.overlay.act(card.id, action)}>{label}</button>
                ))}
            </div>
            <div className="notice-bar"><i style={{ width: `${(left / total) * 100}%` }} /></div>
        </div>
    );
}
