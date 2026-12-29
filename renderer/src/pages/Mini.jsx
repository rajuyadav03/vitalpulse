import { useEffect, useState } from 'react';
import { Pause, Play, Square } from 'lucide-react';
import Ring from '../components/Ring';
import { clock } from '../lib/format';

const api = window.api;

/** The focus time on top of other windows. Drag it where you want. */
export default function Mini() {
    const [focus, setFocus] = useState(null);
    useEffect(() => {
        api.live.get().then((live) => setFocus(live.focus));
        return api.onLive((live) => setFocus(live.focus));
    }, []);
    if (!focus || focus.state === 'idle') return null;
    const running = focus.state === 'running';
    return (
        <div className={running ? 'mini' : 'mini waiting'}>
            <button className="mini-open" aria-label="Open VitalPulse" title="Open VitalPulse" onClick={() => api.app.open()}><Ring share={1 - focus.secondsLeft / (focus.minutes * 60)} size={40} line={4} className="violet" /></button>
            <div><strong role="timer">{clock(focus.secondsLeft)}</strong><span>{running ? focus.label || 'Focus' : 'Paused'}</span></div>
            <button aria-label={running ? 'Pause' : 'Go on'} onClick={() => (running ? api.focus.pause() : api.focus.resume())}>{running ? <Pause size={17} /> : <Play size={17} />}</button>
            <button aria-label="Stop" onClick={() => api.focus.stop()}><Square size={14} /></button>
        </div>
    );
}
