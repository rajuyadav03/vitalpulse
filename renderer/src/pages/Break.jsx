import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import Figure from '../figure/Figure';
import Ring from '../components/Ring';
import Scene, { useSceneTime } from '../scene/Scene';
import { BREAKS as CAMERAS } from '../scene/camera';
import { breakProgress } from '../lib/breakProgress';
import { bell, chime } from '../lib/sound';
import { useCalm, useCountdown } from '../lib/hooks';
import { clock, plural } from '../lib/format';

const skip = () => window.api.overlay.act(0, 'skip');

/** The whole-screen break. */
export default function Break() {
    const [info, setInfo] = useState(null);
    useEffect(() => {
        window.api.overlay.get().then(setInfo);
        const stop = window.api.onOverlay(setInfo);
        const onKey = (event) => { if (event.key === 'Escape') skip(); };
        window.addEventListener('keydown', onKey);
        return () => { stop(); window.removeEventListener('keydown', onKey); };
    }, []);
    return info ? <BreakView info={info} /> : null;
}


function BreakView({ info }) {
    const { kind, seconds, finished } = info;
    useCalm(info.motion);
    const time = useSceneTime(info.scene);
    const left = useCountdown(info.endsAt);
    const [moving, setMoving] = useState(false);
    const played = useRef(false);
    useEffect(() => { const timer = setTimeout(() => setMoving(true), 300); return () => clearTimeout(timer); }, []);
    useEffect(() => {
        if (info.sound && left <= 1.2 && !played.current) { played.current = true; chime(); }
    }, [left, info]);

    const View = { eye: Eyes, move: Moves, breathe: Breathe }[kind];
    return (
        <div className={`break ${kind}${finished ? ' finished' : ''}`}>
            <Scene time={time} camera={CAMERAS[kind][moving ? 1 : 0]} glide={seconds * 1000} motion={info.motion} restful={false} front={1} dim={kind === 'eye' ? 0.2 : 0.34} />
            <div className="break-shade" />
            {!finished && <View info={info} left={left} />}
            {finished && <Finished taken={info.taken} />}
            {!finished && <button className="break-skip" onClick={skip}>Skip this break <kbd>Esc</kbd></button>}
        </div>
    );
}

function Eyes({ info, left }) {
    return (
        <section className="break-middle">
            <h1>Look far away</h1>
            <p>Look out of the window or across the room, at least 6 metres away. Blink slowly.</p>
            <Ring share={left / info.seconds} size={190} line={9} className="mint smooth"><strong className="break-number" role="timer">{Math.ceil(left)}</strong></Ring>
            <p className="soft">{info.sound ? 'A soft sound tells you when it is over.' : 'You do not need to watch this screen.'}</p>
        </section>
    );
}

function Moves({ info, left }) {
    const { steps, seconds } = info;
    const { index, part } = breakProgress(left, seconds, steps.length);
    const step = steps[index];
    const breathing = step.id === 'breathe';
    return (
        <section className="break-moves">
            <div className="break-text" aria-live="polite" key={index}>
                {steps.length > 1 && <span className="break-count">{index + 1} of {steps.length}</span>}
                <h1>{step.name}</h1>
                <p>{step.how}</p>
            </div>
            <div className="break-side">
                {steps.length > 1 && <div className="break-steps" aria-hidden="true">{steps.map((s, i) => <i key={s.id}><b style={{ width: `${(i < index ? 1 : i === index ? part : 0) * 100}%` }} /></i>)}</div>}
                <div className="break-time"><strong role="timer">{clock(Math.ceil(left))}</strong><span>Stop if anything hurts.</span></div>
            </div>
            <div className="break-stage">{breathing ? <Orb /> : <Figure move={step.id} done={part} />}</div>
        </section>
    );
}

const IN = 4000;
const OUT = 6000;

/** Four seconds in, six seconds out. The longer breath out makes the body calm. */
function useBreath() {
    const [phase, setPhase] = useState('ready');
    useEffect(() => {
        let timer = setTimeout(function next(now = 'in') {
            setPhase(now);
            timer = setTimeout(next, now === 'in' ? IN : OUT, now === 'in' ? 'out' : 'in');
        }, 1200);
        return () => clearTimeout(timer);
    }, []);
    return phase;
}

const Orb = ({ phase }) => {
    const own = useBreath();
    return <div className={`orb ${phase || own}`} aria-hidden="true"><i /><i /><i /><i /></div>;
};

function Breathe({ info, left }) {
    const phase = useBreath();
    useEffect(() => {
        if (!info.sound || phase === 'ready') return;
        bell(phase === 'in' ? 329.63 : 246.94, { loud: 0.07, seconds: 2.4 });
    }, [phase, info.sound]);
    return (
        <section className="break-middle">
            <Orb phase={phase} />
            <h1 key={phase} aria-live="polite">{{ ready: 'Sit comfortably', in: 'Breathe in', out: 'Breathe out' }[phase]}</h1>
            <p>{info.sound ? 'You can close your eyes. The high sound means in, the low sound means out.' : 'Breathe in while the light grows and out while it gets smaller.'}</p>
            <span className="break-clock" role="timer">{clock(Math.ceil(left))}</span>
        </section>
    );
}

function Finished({ taken }) {
    return (
        <section className="break-middle well-done">
            <div className="tick" aria-hidden="true"><Ring share={1} size={150} line={8} className="mint"><Check size={70} strokeWidth={2.6} /></Ring>{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--turn': `${i * 30}deg` }} />)}</div>
            <h1>Well done</h1>
            <p>{plural(taken, 'break')} today</p>
        </section>
    );
}
