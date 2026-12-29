import { isCalm } from './hooks';

const COLOURS = ['#6fe9c6', '#ffffff', '#ff8a6b', '#8fc8ff', '#ffd479'];

/** A small shower of sparks around an element, for a target you reached. */
export function burst(element, amount = 26) {
    if (!element || isCalm()) return;
    const box = element.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    for (let i = 0; i < amount; i++) {
        const spark = document.createElement('i');
        spark.className = 'spark';
        const size = 4 + Math.random() * 6;
        Object.assign(spark.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px`, background: COLOURS[i % COLOURS.length] });
        document.body.append(spark);
        const angle = (i / amount) * Math.PI * 2 + Math.random() * 0.5;
        const far = box.width * 0.5 + 34 + Math.random() * 62;
        const [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far];
        spark.animate([
            { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
            { transform: `translate(${dx}px, ${dy - 14}px) scale(1)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${dx * 1.15}px, ${dy + 34}px) scale(0)`, opacity: 0 },
        ], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.15,.75,.35,1)' }).onfinish = () => spark.remove();
    }
}
