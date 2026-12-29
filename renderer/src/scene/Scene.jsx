import { useEffect, useRef, useState } from 'react';
import { PICTURES, SceneEngine } from './engine';
import { viewOf } from './camera';
import { skyStops, timeOfDay } from './time';
import { useSize } from '../lib/hooks';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const percent = (share) => `${share * 100}%`;
const sky = (time) => `linear-gradient(${skyStops(time).map(([place, colour]) => `${colour} ${percent(place)}`).join(', ')})`;

/** The time of day to show. It follows the clock unless one was chosen in Settings. */
export function useSceneTime(choice = 'auto') {
    const [now, setNow] = useState(timeOfDay);
    useEffect(() => {
        const timer = setInterval(() => setNow(timeOfDay()), 60000);
        return () => clearInterval(timer);
    }, []);
    return choice === 'auto' ? now : choice;
}

/** The same view without movement: shown until the living scenery is ready, and on computers that cannot draw it. */
function Still({ time, camera, size, glide }) {
    const [x, y, w, h] = viewOf(camera, size.width || window.innerWidth, size.height || window.innerHeight);
    return (
        <div className="still" style={{ left: percent(-x / w), top: percent(-y / h), width: percent(1 / w), height: percent(1 / h), background: sky(time), transitionDuration: `${glide}ms` }}>
            <img src={PICTURES[time]} alt="" />
        </div>
    );
}

/**
 * @param {string} time - dawn, day, dusk or night
 * @param {Object} camera - see camera.js
 * @param {Array} windows - the visible parts of the canvas, as [x, y, width, height] in pixels
 * @param {number} glide - milliseconds for a camera move
 * @param {boolean} restful - move slowly while another window has the keyboard
 */
export default function Scene({ time, camera, windows, glide = 1300, motion = true, restful = true, front = 0, rain = 0, waves = 0, wind = 0, dim = 0 }) {
    const holder = useRef(null);
    const canvas = useRef(null);
    const engine = useRef(null);
    const size = useSize(holder);
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState('still'); // then 'live', then 'covered': the still picture is not needed any more

    useEffect(() => {
        let timer;
        const onReady = () => { setState('live'); timer = setTimeout(() => setState('covered'), 900); };
        // After a reset of the graphics card a new canvas works again.
        const onLost = () => { clearTimeout(timer); setState('still'); if (attempt < 3) timer = setTimeout(() => setAttempt(attempt + 1), 1500); };
        try {
            engine.current = new SceneEngine(canvas.current, { onReady, onLost, restful });
        } catch (err) {
            console.warn('The moving scenery needs WebGL:', err.message);
        }
        return () => { clearTimeout(timer); engine.current?.stop(); engine.current = null; };
    }, [attempt]);

    useEffect(() => { if (engine.current) { engine.current.windows = windows; engine.current.draw(); } }, [attempt, JSON.stringify(windows)]);
    useEffect(() => { engine.current?.look(camera, false, glide); }, [attempt, JSON.stringify(camera)]);
    useEffect(() => {
        engine.current?.set({ time, still: !motion || calm(), front, rain, waves, wind, dim }).catch((err) => console.warn('The moving scenery stopped:', err.message));
    }, [attempt, time, motion, front, rain, waves, wind, dim]);

    return (
        <div ref={holder} className="scene" aria-hidden="true">
            {state !== 'covered' && <Still time={time} camera={camera} size={size} glide={glide} />}
            <canvas key={attempt} ref={canvas} className={state === 'still' ? '' : 'live'} />
        </div>
    );
}
