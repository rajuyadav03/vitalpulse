import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { errorText } from './format';

const api = window.api;

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const seen = new Map();

/**
 * Loads data, and loads it again when something saved has changed.
 * With a `name` the last answer is kept, so a page that opens again is there at once.
 * If there is nothing to show because of an error, main.jsx shows the error. An empty window helps nobody.
 */
export function useData(load, deps = [], name = null) {
    const [data, setData] = useState(() => seen.get(name) ?? null);
    const [error, setError] = useState(null);
    const latest = useRef(load);
    latest.current = load;

    useEffect(() => {
        let open = true;
        const run = async () => {
            try {
                const value = await latest.current();
                if (name) seen.set(name, value);
                if (open) setData(value);
            } catch (err) {
                console.error(err);
                if (open) setError(err);
            }
        };
        run();
        const stop = api.onChanged(run);
        return () => { open = false; stop(); };
    // The caller lists what the request depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    if (error && data === null) throw error;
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

/** True when the person wants a calm screen: no movement except what is needed. */
export const isCalm = () => document.documentElement.classList.contains('calm');

export function useCalm(motion) {
    useLayoutEffect(() => {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)');
        const update = () => document.documentElement.classList.toggle('calm', !motion || query.matches);
        update();
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, [motion]);
}

/** The same as a value, for parts that must notice when it changes. */
export function useIsCalm() {
    const [calm, setCalm] = useState(isCalm);
    useEffect(() => {
        const update = () => setCalm(isCalm());
        const observer = new MutationObserver(update);
        observer.observe(document.documentElement, { attributeFilter: ['class'] });
        update();
        return () => observer.disconnect();
    }, []);
    return calm;
}

/** A number that runs to its new value instead of jumping. */
export function useCountUp(value, ms = 900) {
    const [shown, setShown] = useState(() => (isCalm() ? value : 0));
    const now = useRef(shown);
    useEffect(() => {
        if (isCalm()) { now.current = value; setShown(value); return undefined; }
        const from = now.current;
        const start = performance.now();
        let frame;
        const step = (time) => {
            const t = Math.min(1, Math.max(0, (time - start) / ms));
            now.current = from + (value - from) * (1 - (1 - t) ** 3);
            setShown(now.current);
            if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [value, ms]);
    return shown;
}

/** The size of an element, also when it changes. */
export function useSize(ref) {
    const [size, setSize] = useState({ width: 0, height: 0 });
    useLayoutEffect(() => {
        const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [ref]);
    return size;
}
