import { useEffect } from 'react';

/** One line at the top of the screen for a few seconds. You do not need to click anything. */
export default function Hint({ kind }) {
    useEffect(() => { document.documentElement.classList.add('see-through'); }, []);
    return (
        <div className="hint-pill" role="status">
            {kind === 'blink' ? (
                <svg className="hint-eye" width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
                    <g><path d="M3 19 Q19 3 35 19 Q19 35 3 19Z" /><circle cx="19" cy="19" r="6" /></g>
                </svg>
            ) : (
                <svg className="hint-spine" width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
                    <circle cx="19" cy="7" r="4.6" /><path d="M19 13 V33" /><path d="M9 20 Q19 13 29 20" />
                </svg>
            )}
            <span>{kind === 'blink' ? 'Blink a few times' : 'Sit tall, drop your shoulders'}</span>
        </div>
    );
}
