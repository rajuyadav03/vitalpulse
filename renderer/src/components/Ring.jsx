/** A round gauge. `share` goes from 0 to 1. The colour comes from --series in the CSS, and --wide there can change the size. */
export default function Ring({ share, size = 64, line = 6, className = '', children }) {
    const r = (size - line) / 2;
    const around = 2 * Math.PI * r;
    const filled = Math.min(1, Math.max(0, share || 0));
    return (
        <span className={`ring ${className}`} style={{ '--size': `${size}px`, '--around': around }}>
            <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
                <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={line} />
                {filled > 0 && <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={line} strokeDasharray={around} strokeDashoffset={around * (1 - filled)} />}
            </svg>
            {children}
        </span>
    );
}
