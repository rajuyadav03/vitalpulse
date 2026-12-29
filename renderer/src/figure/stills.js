/** A still picture of every stretch: shown until the moving figure is ready, and on computers that cannot draw it. */
const files = import.meta.glob('../assets/moves/*.webp', { eager: true, import: 'default' });

export const STILLS = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.match(/(\w+)\.webp$/)[1], url]));

/** The moment of the stretch that is on the still picture, in seconds. */
export const stillMoment = (move) => ({ stand: 0, shoulderRoll: 2, wristCircle: 2 }[move] ?? 3);
