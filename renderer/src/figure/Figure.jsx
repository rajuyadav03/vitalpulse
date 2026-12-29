import { useEffect, useRef, useState } from 'react';
import { FigureEngine } from './engine';
import { STILLS } from './stills';

/** A person who shows the stretch. `done` (0 to 1) fills the ring on the floor. */
export default function Figure({ move, done = 0, ring = 1 }) {
    const canvas = useRef(null);
    const engine = useRef(null);
    const [attempt, setAttempt] = useState(0);
    const [live, setLive] = useState(false);

    useEffect(() => {
        let timer;
        const onLost = () => { setLive(false); if (attempt < 3) timer = setTimeout(() => setAttempt(attempt + 1), 1500); };
        try {
            engine.current = new FigureEngine(canvas.current, { onReady: () => setLive(true), onLost });
            engine.current.ready.catch((err) => console.warn('The moving figure stopped:', err.message));
        } catch (err) {
            console.warn('The moving figure needs WebGL:', err.message);
        }
        return () => { clearTimeout(timer); engine.current?.stop(); engine.current = null; };
    }, [attempt]);
    useEffect(() => { engine.current?.show(move); }, [attempt, move]);
    useEffect(() => { if (engine.current) { engine.current.done = done; engine.current.ring = ring; } }, [attempt, done, ring]);
    return (
        <div className={live ? 'figure live' : 'figure'} aria-hidden="true">
            <img src={STILLS[move] || STILLS.stand} alt="" />
            <canvas key={attempt} ref={canvas} />
        </div>
    );
}
