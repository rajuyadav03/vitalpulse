import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

/** A page: a title over the scenery, and a sheet with the content that slides over it. */
export function Page({ title, note, actions, className = '', children }) {
    return (
        <>
            <header className="hero">
                <div className="wrap">
                    <div className="hero-title"><h1>{title}</h1>{note && <p>{note}</p>}</div>
                    {actions && <div className="actions on-scene">{actions}</div>}
                </div>
            </header>
            <div className={`sheet ${className}`}><div className="wrap">{children}</div></div>
        </>
    );
}

export function Card({ title, aside, className = '', children, ...rest }) {
    return (
        <section className={`card ${className}`} {...rest}>
            {title && <div className="card-head"><h2>{title}</h2>{aside}</div>}
            {children}
        </section>
    );
}

export function Choice({ value, options, onChange, label, className = '' }) {
    return (
        <div className={`choice ${className}`} role="radiogroup" aria-label={label}>
            {options.map(([id, text, Icon]) => (
                <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>{Icon && <Icon size={16} />}{text}</button>
            ))}
        </div>
    );
}

export function Switch({ checked, onChange, label }) {
    return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)}><i /></button>;
}

export function Stepper({ value, onAdd, onRemove, label, canRemove = true }) {
    return (
        <div className="stepper">
            <button type="button" aria-label={`Remove ${label}`} disabled={!canRemove} onClick={onRemove}><Minus size={16} /></button>
            {value !== undefined && <span>{value}</span>}
            <button type="button" aria-label={`Add ${label}`} onClick={onAdd}><Plus size={16} /></button>
        </div>
    );
}

/** Asks once more before something that cannot be undone. */
export function ConfirmButton({ children, question, onConfirm, className = 'button' }) {
    const [asking, setAsking] = useState(false);
    useEffect(() => {
        if (!asking) return undefined;
        const timer = setTimeout(() => setAsking(false), 6000);
        return () => clearTimeout(timer);
    }, [asking]);
    if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{children}</button>;
    return (
        <span className="confirm">
            <button type="button" className="button danger" onClick={() => { setAsking(false); onConfirm(); }}>{question}</button>
            <button type="button" className="button quiet" onClick={() => setAsking(false)}>Cancel</button>
        </span>
    );
}

export const Empty = ({ children }) => <p className="empty">{children}</p>;
