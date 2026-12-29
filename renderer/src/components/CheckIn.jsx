import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';

export const MOODS = ['Bad', 'Not great', 'Okay', 'Good', 'Great'];
export const HURTS = [['eyes', 'Eyes'], ['head', 'Head'], ['neck', 'Neck'], ['shoulders', 'Shoulders'], ['back', 'Back'], ['wrists', 'Wrists']];

const MOUTHS = ['M8 17.2 Q12 12.4 16 17.2', 'M8.3 16.4 Q12 14.2 15.7 16.4', 'M8.4 15.6 Q12 15.6 15.6 15.6', 'M8 14.6 Q12 17.8 16 14.6', 'M7.4 13.8 Q12 20.6 16.6 13.8'];

export function Face({ mood, size = 40 }) {
    return (
        <svg className={`face m${mood}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <circle className="face-skin" cx="12" cy="12" r="10.5" />
            <g className="face-eyes"><circle cx="8.6" cy="9.8" r="1.25" /><circle cx="15.4" cy="9.8" r="1.25" /></g>
            <path className="face-mouth" d={MOUTHS[mood - 1]} />
        </svg>
    );
}

export function Faces({ value, onPick }) {
    const box = useRef(null);
    // Now and then one of the faces winks.
    useEffect(() => {
        const timer = setInterval(() => {
            const face = box.current.querySelectorAll('.face')[Math.floor(Math.random() * 5)];
            face.classList.add('wink');
            setTimeout(() => face.classList.remove('wink'), 320);
        }, 1700);
        return () => clearInterval(timer);
    }, []);
    return (
        <div className="faces" role="radiogroup" aria-label="How does today feel?" ref={box}>
            {MOODS.map((name, i) => (
                <button key={name} type="button" role="radio" aria-checked={value === i + 1} className={value === i + 1 ? 'on' : ''} onClick={() => onPick(i + 1)}>
                    <Face mood={i + 1} /><span>{name}</span>
                </button>
            ))}
        </div>
    );
}

export function Hurts({ value, onChange }) {
    const toggle = (id) => onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id]);
    return (
        <div className="chips" role="group" aria-label="Does anything hurt?">
            {HURTS.map(([id, name]) => <button key={id} type="button" aria-pressed={value.includes(id)} className={value.includes(id) ? 'chip on' : 'chip'} onClick={() => toggle(id)}>{name}</button>)}
        </div>
    );
}

/** One line to clear your head: what do you start with tomorrow? */
export function Tomorrow({ onAdd, autoFocus = false }) {
    const [text, setText] = useState('');
    const add = (event) => { event.preventDefault(); if (text.trim()) onAdd(text.trim()); };
    return (
        <form className="tomorrow" onSubmit={add}>
            <input autoFocus={autoFocus} value={text} maxLength={200} placeholder="First task for tomorrow" aria-label="First task for tomorrow" onChange={(e) => setText(e.target.value)} />
            <button className="icon-button" aria-label="Save for tomorrow" disabled={!text.trim()}>{text.trim() ? <Check size={18} /> : <ArrowRight size={18} />}</button>
        </form>
    );
}
