/** The painted pictures are 16 by 9. */
const SHAPE = 9 / 16;

/** Every page looks at the same scenery from another place. `sheet` is where the page covers it, in pixels. */
export const PAGES = {
    setup: () => ({ x: 0.66, y: 0.622, left: 0.72, top: 0.72, zoom: 1.12 }),
    today: (sheet) => ({ x: 0.55, y: 0.622, left: 0.64, top: sheet - 58, zoom: 1 }),
    focus: () => ({ x: 0.5, y: 0.5, left: 0.5, top: 0.48, zoom: 1.03 }),
    running: () => ({ x: 0.52, y: 0.5, left: 0.5, top: 0.48, zoom: 1.24 }),
    insights: () => ({ x: 0.3, y: 0.4, left: 0.4, top: 92, zoom: 1.32 }),
    plan: () => ({ x: 0.78, y: 0.5, left: 0.7, top: 108, zoom: 1.4 }),
    settings: () => ({ x: 0.56, y: 0.33, left: 0.6, top: 108, zoom: 1.55 }),
};

/** Where the camera starts in a break, and where it slowly goes. */
export const BREAKS = {
    eye: [{ x: 0.5, y: 0.5, left: 0.5, top: 0.5, zoom: 1 }, { x: 0.55, y: 0.4, left: 0.5, top: 0.42, zoom: 1.5 }],
    move: [{ x: 0.36, y: 0.56, left: 0.5, top: 0.5, zoom: 1.12 }, { x: 0.44, y: 0.56, left: 0.5, top: 0.5, zoom: 1.2 }],
    breathe: [{ x: 0.5, y: 0.55, left: 0.5, top: 0.52, zoom: 1.02 }, { x: 0.5, y: 0.5, left: 0.5, top: 0.5, zoom: 1.16 }],
};

/**
 * Which part of the picture is visible: left, top, width and height, each from 0 to 1.
 * A camera says which point of the picture (x, y) sits at which point of the window (left, top), and how close it is.
 * `top` can also be a distance in pixels.
 */
export function viewOf({ x, y, left, top, zoom }, width, height) {
    const pixels = top > 1;
    // The picture fills the whole height. With a page in front, it goes a little below the edge of that page.
    const close = Math.max(zoom, (pixels ? top + 130 : height) / (width * SHAPE));
    const w = 1 / close;
    const h = height / (width * SHAPE * close);
    const start = Math.min(1 - w, Math.max(0, x - left * w));
    const from = y - (pixels ? top / height : top) * h;
    return [start, Math.max(0, pixels ? from : Math.min(1 - h, from)), w, h];
}
