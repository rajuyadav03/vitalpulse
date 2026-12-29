import { useEffect, useState } from 'react';
import { Check, Droplet, Eye, EyeOff, PersonStanding, MoveVertical, ShieldCheck } from 'lucide-react';
import Figure from '../figure/Figure';
import { Switch } from '../components/ui';
import { AREAS } from '../lib/areas';
import { useApp } from '../lib/hooks';

const ICONS = { eyes: Eye, blink: EyeOff, move: PersonStanding, posture: MoveVertical, water: Droplet };

/** The whole setup is one question. The figure answers at once with a stretch that helps. */
export default function Setup() {
    const { settings, run } = useApp();
    const [areas, setAreas] = useState([]);
    const [move, setMove] = useState('stand');
    const [promises, setPromises] = useState([]);
    const [startAtLogin, setStartAtLogin] = useState(true);
    useEffect(() => { window.api.setup.preview(areas).then(setPromises); }, [areas]);

    const toggle = ({ id, move: shows }) => {
        const on = !areas.includes(id);
        const next = on ? [...areas, id] : areas.filter((other) => other !== id);
        setAreas(next);
        setMove(on ? shows : AREAS.find((area) => area.id === next.at(-1))?.move || 'stand');
    };
    const start = async () => {
        const done = await run(window.api.setup.finish(areas));
        if (done && settings.canStartAtLogin && startAtLogin) run(window.api.settings.startAtLogin(true));
    };

    return (
        <main className="setup">
            <section className="setup-card">
                <h1>Feel better at your desk</h1>
                <p>What bothers you? Choose as many as you like.</p>
                <div className="areas">
                    {AREAS.map((area) => {
                        const on = areas.includes(area.id);
                        return (
                            <button key={area.id} type="button" aria-pressed={on} className={on ? 'on' : ''} onClick={() => toggle(area)}>
                                <area.icon size={20} strokeWidth={1.8} /><span>{area.name}</span>{on && <Check size={16} strokeWidth={3} />}
                            </button>
                        );
                    })}
                </div>
                <h2>{areas.length ? 'You will get' : 'A good start for everyone'}</h2>
                <ul className="promises">
                    {promises.map(({ icon, text, when }) => {
                        const Icon = ICONS[icon];
                        return <li key={icon}><Icon size={18} strokeWidth={1.9} /><span>{text}</span><em>{when}</em></li>;
                    })}
                </ul>
                <button className="button primary large" onClick={start}>Start</button>
                {settings.canStartAtLogin && <div className="setup-login"><span>Open when the computer starts</span><Switch label="Open when the computer starts" checked={startAtLogin} onChange={setStartAtLogin} /></div>}
            </section>
            <div className="setup-side">
                <div className="setup-figure"><Figure move={move} done={1} ring={0.8} /></div>
                <small><ShieldCheck size={16} /> No account. Everything stays on this computer.</small>
            </div>
        </main>
    );
}
