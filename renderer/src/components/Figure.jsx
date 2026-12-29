/** A simple moving figure that shows each stretch. The movement is in app.css. */

export const EXERCISES = {
    reach: { name: 'Reach up', how: 'Stand up. Stretch both arms over your head and breathe in, then lower them slowly.' },
    neck: { name: 'Neck tilts', how: 'Drop your ear towards one shoulder. Hold for a breath, then change sides.' },
    shoulders: { name: 'Shoulder rolls', how: 'Lift your shoulders up, back and down in slow circles.' },
    wrists: { name: 'Wrist stretch', how: 'Hold one arm straight out. Bend the hand up, then down. Change arms halfway.' },
    side: { name: 'Side bends', how: 'Raise your arms and lean slowly to one side, then the other.' },
};

/**
 * Which stretch to show now. The clock of a computer can jump, so the result always stays inside the list.
 * @returns {{ index: number, done: number }} done goes from 0 to 1 over the whole break
 */
export function breakProgress(left, seconds, steps) {
    const done = Math.min(1, Math.max(0, 1 - left / seconds));
    return { done, index: Math.min(Math.max(0, steps - 1), Math.floor(done * steps)) };
}

export default function Figure({ move }) {
    return (
        <svg className={`figure ${move}`} viewBox="0 0 220 230" aria-hidden="true">
            <line className="floor" x1="50" x2="170" y1="216" y2="216" />
            <path d="M110 138 L92 212 M110 138 L128 212" />
            <g className="upper">
                <path d="M110 74 V138" />
                <g className="arm left"><path d="M110 84 L110 136" /></g>
                <g className="arm right"><path d="M110 84 L110 124" /><path className="hand" d="M110 124 L110 138" /></g>
                <g className="head"><path d="M110 74 V58" /><circle cx="110" cy="46" r="17" /></g>
            </g>
        </svg>
    );
}
