import { useEffect, useRef, useState } from 'react';
import { Bell, Check, Droplet, Eye, PersonStanding, X } from 'lucide-react';
import Figure from '../figure/Figure';
import Ring from '../components/Ring';
import { Faces, Hurts, Tomorrow } from '../components/CheckIn';
import { breakProgress } from '../lib/breakProgress';
import { chime } from '../lib/sound';
import { useCountdown } from '../lib/hooks';
import { timeOfDay } from '../scene/time';
import dawn from '../assets/scenes/small-dawn.webp';
import day from '../assets/scenes/small-day.webp';
import dusk from '../assets/scenes/small-dusk.webp';
import night from '../assets/scenes/small-night.webp';

const PICTURES = { dawn, day, dusk, night };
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
    if (!card) return null;
    return card.type === 'checkin' ? <DayCard key={card.id} card={card} /> : <NoticeCard key={card.id} card={card} />;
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
    const progress = isBreak ? breakProgress(left, total, card.steps.length) : null;
    const step = isBreak && card.steps.length ? card.steps[progress.index] : null;
    const title = isBreak ? (step ? step.name : 'Look far away') : card.title;
    const body = isBreak ? (step ? step.how : 'Pick something at least 6 metres away and let your eyes relax.') : card.body;
    return (
        <div className={`notice card-${card.type}`} role="alert">
            <div className="notice-picture" style={{ backgroundImage: `url(${PICTURES[timeOfDay()]})` }}>
                {step && step.id !== 'breathe'
                    ? <Figure move={step.id} done={progress.part} />
                    : <Ring share={total ? left / total : 1} size={62} line={4} className="mint smooth">{isBreak ? <strong>{Math.ceil(left)}</strong> : <Icon size={26} strokeWidth={1.8} />}</Ring>}
            </div>
            <div className="notice-main">
                <div className="notice-text"><strong>{title}</strong><span>{body}</span></div>
                <div className="actions">
                    {step && <span className="notice-left">{Math.ceil(left)} s</span>}
                    {BUTTONS[card.type].map(([action, label], i, list) => (
                        <button key={action} className={i === list.length - 1 && !isBreak ? 'button small primary' : 'button small quiet'} onClick={() => window.api.overlay.act(card.id, action)}>{label}</button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** The evening question: a face, what hurts, and a first task for tomorrow. Each part can be left out. */
function DayCard({ card }) {
    const [part, setPart] = useState('mood');
    const [hurts, setHurts] = useState([]);
    const close = (action) => window.api.overlay.act(card.id, action);
    const pickMood = async (mood) => {
        close('stay');
        await window.api.checkin.save({ mood });
        setPart('hurts');
    };
    const saveHurts = async () => { await window.api.checkin.save({ hurts }); setPart('tomorrow'); };
    const addTask = async (text) => { await window.api.goals.tomorrow(text); setPart('end'); setTimeout(() => close('done'), 1500); };
    const text = {
        mood: ['How did today feel?', 'One click. It helps to find what is good for you.'],
        hurts: ['Does anything hurt?', 'Tomorrow you get stretches for it.'],
        tomorrow: ['What do you start with tomorrow?', 'Write it down and let it go for today.'],
        end: ['Saved. Have a good evening.', 'It will be on your list tomorrow.'],
    }[part];
    return (
        <div className="notice day-card" role="alert">
            <button className="icon-button day-close" aria-label="Close" onClick={() => close(part === 'mood' ? 'skip' : 'done')}><X size={17} /></button>
            <div className="notice-text"><strong>{text[0]}</strong><span>{text[1]}</span></div>
            <div className="day-part" key={part}>
                {part === 'mood' && <Faces value={null} onPick={pickMood} />}
                {part === 'hurts' && <><Hurts value={hurts} onChange={setHurts} /><div className="actions"><button className="button small primary" onClick={saveHurts}>{hurts.length ? 'Save' : 'Nothing hurts'}</button></div></>}
                {part === 'tomorrow' && <><Tomorrow autoFocus onAdd={addTask} /><div className="actions"><button className="button small quiet" onClick={() => close('done')}>No task</button></div></>}
                {part === 'end' && <Check className="day-end" size={44} strokeWidth={2.4} />}
            </div>
        </div>
    );
}
