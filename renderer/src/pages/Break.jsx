import { useEffect, useRef, useState } from 'react';
import Figure, { EXERCISES, breakProgress } from '../components/Figure';
import { chime, useCountdown } from '../lib/hooks';
import { clock } from '../lib/format';

const skip = () => window.api.overlay.act(0, 'skip');

/** The whole-screen break. */
export default function Break() {
    const [info, setInfo] = useState(null);
    useEffect(() => {
        window.api.overlay.get().then(setInfo);
        const onKey = (event) => { if (event.key === 'Escape') skip(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);
    return info ? <BreakView info={info} /> : null;
}

function BreakView({ info }) {
    const left = useCountdown(info.endsAt);
    const played = useRef(false);
    useEffect(() => {
        if (info.sound && left <= 1.2 && !played.current) { played.current = true; chime(); }
    }, [left, info]);

    const { done, index } = breakProgress(left, info.seconds, info.steps.length);
    const move = info.steps[index];
    return (
        <div className={`break ${info.kind}`}>
            <div className="break-text" aria-live="polite">
                <h1>{info.kind === 'eye' ? 'Look far away' : EXERCISES[move].name}</h1>
                <p>{info.kind === 'eye' ? 'Pick something about 6 metres away. Blink slowly and let your eyes relax.' : EXERCISES[move].how}</p>
            </div>
            {info.kind === 'eye' ? (
                <div className="horizon" aria-hidden="true"><i /><i /><i /></div>
            ) : <Figure key={move} move={move} />}
            <div className="break-time">{info.seconds >= 60 ? clock(Math.ceil(left)) : Math.ceil(left)}</div>
            {info.steps.length > 0 && <div className="break-steps" aria-hidden="true">{info.steps.map((s, i) => <i key={s}><b style={{ width: `${Math.min(1, Math.max(0, done * info.steps.length - i)) * 100}%` }} /></i>)}</div>}
            <button className="break-skip" onClick={skip}>Skip this break <kbd>Esc</kbd></button>
        </div>
    );
}
