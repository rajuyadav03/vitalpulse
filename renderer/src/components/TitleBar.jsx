import { Minus, Square, X } from 'lucide-react';

export function Mark({ size = 20 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M1.5 12.5h5l2.2-6 4 12 2.6-8 1.4 2h5.8" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

export default function TitleBar({ platform }) {
    const mac = platform === 'darwin';
    return (
        <header className={mac ? 'titlebar mac' : 'titlebar'}>
            <div className="brand"><Mark /> VitalPulse</div>
            {!mac && (
                <div className="window-buttons">
                    <button aria-label="Minimise" onClick={() => window.api.app.minimize()}><Minus size={15} /></button>
                    <button aria-label="Maximise" onClick={() => window.api.app.maximize()}><Square size={12} /></button>
                    <button aria-label="Close to tray" className="close" onClick={() => window.api.app.hide()}><X size={16} /></button>
                </div>
            )}
        </header>
    );
}
