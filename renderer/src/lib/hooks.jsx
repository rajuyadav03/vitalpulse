import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { errorText } from './format';

const api = window.api;

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

/** Loads data, and loads it again when something saved has changed. */
export function useData(load, deps = []) {
    const [data, setData] = useState(null);
    const latest = useRef(load);
    latest.current = load;

    useEffect(() => {
        let open = true;
        const run = () => latest.current().then((value) => { if (open) setData(value); }).catch((err) => console.error(err));
        run();
        const stop = api.onChanged(run);
        return () => { open = false; stop(); };
    // The caller lists what the request depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    return data;
}

/** Breaks, focus and coming reminders, once a second. */
export function useLiveSource() {
    const [live, setLive] = useState(null);
    useEffect(() => {
        const refresh = () => api.live.get().then(setLive);
        refresh();
        const stops = [api.onLive(setLive), api.onChanged(refresh)];
        return () => stops.forEach((stop) => stop());
    }, []);
    return live;
}

/** Short messages at the bottom of the window. */
export function useToasts() {
    const [toasts, setToasts] = useState([]);
    const toast = useCallback((text, bad = false) => {
        const id = Math.random();
        setToasts((list) => [...list.slice(-2), { id, text, bad }]);
        setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), bad ? 8000 : 4000);
    }, []);
    /** Run a request and show the reason when it fails. */
    const run = useCallback(async (request, success) => {
        try {
            const result = await request;
            if (success) toast(success);
            return result ?? true;
        } catch (err) {
            toast(errorText(err), true);
            return false;
        }
    }, [toast]);
    return { toasts, toast, run };
}

/** Seconds left until a moment, updated smoothly. */
export function useCountdown(endsAt) {
    const [left, setLeft] = useState(() => Math.max(0, (endsAt - Date.now()) / 1000));
    useEffect(() => {
        const update = () => setLeft(Math.max(0, (endsAt - Date.now()) / 1000));
        update();
        const timer = setInterval(update, 200);
        return () => clearInterval(timer);
    }, [endsAt]);
    return left;
}

/** Two soft notes, so you know the break is over while you look away. */
export function chime() {
    try {
        const audio = new AudioContext();
        [523.25, 783.99].forEach((pitch, i) => {
            const tone = audio.createOscillator();
            const volume = audio.createGain();
            const at = audio.currentTime + i * 0.22;
            tone.frequency.value = pitch;
            volume.gain.setValueAtTime(0, at);
            volume.gain.linearRampToValueAtTime(0.12, at + 0.03);
            volume.gain.exponentialRampToValueAtTime(0.001, at + 0.7);
            tone.connect(volume).connect(audio.destination);
            tone.start(at);
            tone.stop(at + 0.75);
        });
    } catch { /* no sound device */ }
}
