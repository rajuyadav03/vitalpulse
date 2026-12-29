import dawn from '../assets/scenes/dawn.webp';
import day from '../assets/scenes/day.webp';
import dusk from '../assets/scenes/dusk.webp';
import night from '../assets/scenes/night.webp';
import front from '../assets/scenes/front.webp';
import { everyFrame } from '../lib/frames';
import { makeProgram, makeSheet } from '../lib/gl';
import { AIR, PLACE, TIMES } from './shader';
import { viewOf } from './camera';
import { skyStops } from './time';

export const PICTURES = { dawn, day, dusk, night };

const CAMERA_MS = 1300;
const FADE_MS = 1600;
const AIR_SIZE = [640, 240];
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);

/** Draws the living scenery on a canvas. The camera is explained in camera.js. */
export class SceneEngine {
    /**
     * @param {{ onReady?: Function, onLost?: Function }} tell
     *   onReady: the first picture is there. onLost: the graphics card was reset, so make a new engine.
     * @param {{ restful?: boolean }} options - restful: move slowly while you work in another window
     */
    constructor(canvas, { onReady, onLost, restful = true } = {}) {
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
        if (!gl) throw new Error('No WebGL');
        this.canvas = canvas;
        this.gl = gl;
        this.onReady = onReady;
        this.restful = restful;
        this.loading = {};
        this.textures = {};
        this.settings = { time: 'night', still: false, front: 0, rain: 0, waves: 0, wind: 0, dim: 0 };
        this.now = { front: 0, rain: 0, waves: 0, wind: 0, dim: 0 };
        this.mouse = { x: 0, y: 0, toX: 0, toY: 0 };
        this.camera = { x: 0.5, y: 0.5, left: 0.5, top: 0.5, zoom: 1 };
        this.view = null;     // the part of the picture on the screen now
        this.viewFrom = null; // where a camera move started
        this.clock = 40 + Math.random() * 60;
        this.scale = 1;
        this.slow = 0;
        this.ready = false;
        this.onMove = (event) => { this.mouse.toX = (event.clientX / window.innerWidth) * 2 - 1; this.mouse.toY = (event.clientY / window.innerHeight) * 2 - 1; };
        window.addEventListener('pointermove', this.onMove);
        canvas.addEventListener('webglcontextlost', () => { if (!this.stopped) { this.stop(); onLost?.(); } });
        this.observer = new ResizeObserver(() => { this.resize(); this.draw(); });
        this.observer.observe(canvas);
        this.resize();
        this.programs = this.prepare();
        this.load(front).then((texture) => { this.textures.front = texture; this.draw(); }).catch(() => { /* fine without the trees in front */ });
    }

    async prepare() {
        const { gl } = this;
        const [air, place] = await Promise.all([makeProgram(gl, AIR), makeProgram(gl, PLACE)]);
        if (this.stopped) return;
        place.use();
        ['uPicture', 'uBefore', 'uNear', 'uAir'].forEach((name, i) => place.set.whole(name, i));
        this.air = air;
        this.place = place;
        this.sheet = makeSheet(gl, ...AIR_SIZE, { format: gl.getExtension('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8 });
    }

    async load(url) {
        const image = new Image();
        image.src = url;
        await image.decode();
        const width = Math.min(2560, Math.max(1280, Math.ceil((window.screen.width * window.devicePixelRatio) / 320) * 320));
        const bitmap = await createImageBitmap(image, { resizeWidth: width, resizeHeight: Math.round(width * 0.5625), resizeQuality: 'high', premultiplyAlpha: 'premultiply' });
        const { gl } = this;
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT); // the lake can go on below the picture
        bitmap.close();
        return texture;
    }

    async set(settings) {
        const before = this.settings.time;
        Object.assign(this.settings, settings);
        const { time } = this.settings;
        this.loading[time] ??= this.load(PICTURES[time]);
        const [texture] = await Promise.all([this.loading[time], this.programs]);
        if (this.stopped) return;
        this.textures[time] = texture;
        if (this.settings.time !== time) return;
        if (this.ready && before !== time) { this.from = before; this.fadeStart = performance.now(); }
        const first = !this.ready;
        this.ready = true;
        if (this.settings.still) this.finishMoves();
        this.draw();
        this.start();
        if (first) this.onReady?.();
    }

    /** Move to another point of view. The first one is set at once. */
    look(camera, instant = false, ms = CAMERA_MS) {
        this.camera = camera;
        this.cameraMs = ms;
        this.viewFrom = this.view && !instant && !this.settings.still ? this.view : null;
        this.cameraStart = performance.now();
        if (this.viewFrom) this.start();
        else this.draw();
    }

    /** Between two cameras the visible part itself moves, so the way is always short and straight. */
    findView() {
        const goal = viewOf(this.camera, this.box.width, this.box.height);
        const part = (performance.now() - this.cameraStart) / this.cameraMs;
        if (part >= 1) this.viewFrom = null;
        this.view = this.viewFrom ? mix(this.viewFrom, goal, ease(part)) : goal;
        return this.view;
    }

    finishMoves() {
        this.viewFrom = null;
        this.fadeStart = null;
        for (const key of Object.keys(this.now)) this.now[key] = this.settings[key];
    }

    resize() {
        const box = this.canvas.getBoundingClientRect();
        const ratio = Math.min(1.5, window.devicePixelRatio) * this.scale;
        this.box = box;
        this.canvas.width = Math.max(2, Math.round(box.width * ratio));
        this.canvas.height = Math.max(2, Math.round(box.height * ratio));
    }

    start() {
        if (this.rest || this.stopped || this.settings.still) return;
        this.last = performance.now();
        this.rest = everyFrame((now) => {
            if (this.settings.still) { this.rest(); this.rest = null; return; }
            this.watchSpeed(now - this.last);
            this.step(Math.min(0.1, Math.max(0, now - this.last) / 1000), now);
            this.last = now;
            this.draw();
        }, { restful: this.restful });
    }

    /** On a weak computer the picture is drawn smaller. */
    watchSpeed(ms) {
        if ((this.restful && !document.hasFocus()) || ms > 1000) return;
        this.slow = ms > 46 ? this.slow + 1 : Math.max(0, this.slow - 1);
        if (this.slow > 45 && this.scale > 0.5) { this.scale -= 0.25; this.slow = 0; this.resize(); }
    }

    step(seconds, now) {
        this.clock += seconds;
        for (const key of Object.keys(this.now)) this.now[key] += (this.settings[key] - this.now[key]) * Math.min(1, seconds * 2.2);
        this.mouse.x += (this.mouse.toX - this.mouse.x) * Math.min(1, seconds * 2.6);
        this.mouse.y += (this.mouse.toY - this.mouse.y) * Math.min(1, seconds * 2.6);

        if (this.fadeStart && now - this.fadeStart > FADE_MS) this.fadeStart = null;
    }

    draw() {
        const { gl, air, place, sheet, textures, settings, now, box, canvas } = this;
        if (!this.ready || this.stopped || gl.isContextLost()) return;
        const fade = this.fadeStart ? Math.min(1, (performance.now() - this.fadeStart) / FADE_MS) : 1;
        const colours = TIMES[settings.time];
        const before = TIMES[this.from] || colours;
        const start = (program, width, height) => {
            program.use();
            for (const [name, value] of Object.entries(colours)) {
                const shown = fade < 1 ? mix(before[name], value, fade) : value;
                if (Array.isArray(shown)) program.set.three(name, shown); else program.set.one(name, shown);
            }
            program.set.two('uSize', width, height);
            program.set.one('uTime', this.clock);
            program.set.one('uWind', now.wind);
        };

        // The air moves slowly, so every second picture is enough.
        this.airTurn = !this.airTurn;
        if (this.airTurn || settings.still) {
            start(air, sheet.width, sheet.height);
            gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.target);
            gl.disable(gl.SCISSOR_TEST);
            gl.viewport(0, 0, sheet.width, sheet.height);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        start(place, canvas.width, canvas.height);
        place.set.four('uView', this.findView());
        place.set.two('uMouse', this.mouse.x, this.mouse.y);
        place.set.one('uFade', fade);
        place.set.one('uRain', now.rain);
        place.set.one('uWaves', now.waves);
        place.set.one('uDim', now.dim);
        place.set.one('uFront', textures.front ? now.front : 0);
        const main = textures[settings.time];
        [main, textures[this.from] || main, textures.front || main, sheet.texture].forEach((texture, i) => {
            gl.activeTexture(gl.TEXTURE0 + i);
            gl.bindTexture(gl.TEXTURE_2D, texture);
        });
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.enable(gl.SCISSOR_TEST);
        // Only the parts that are not covered by the page are drawn.
        const ratio = canvas.width / box.width;
        for (const [x, y, w, h] of this.windows || [[0, 0, box.width, box.height]]) {
            gl.scissor(Math.floor(x * ratio), Math.floor((box.height - y - h) * ratio), Math.ceil(w * ratio) + 1, Math.ceil(h * ratio) + 1);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
    }

    stop() {
        this.stopped = true;
        this.rest?.();
        window.removeEventListener('pointermove', this.onMove);
        this.observer.disconnect();
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
}

/** One still picture of the scenery, with this many pixels. */
export async function snapshot(time, camera, width, height) {
    const holder = document.createElement('canvas');
    const ratio = Math.min(1.5, window.devicePixelRatio);
    Object.assign(holder.style, { position: 'fixed', left: '-9999px', top: '0', width: `${width / ratio}px`, height: `${height / ratio}px` });
    document.body.append(holder);
    let engine = null;
    try {
        engine = new SceneEngine(holder);
        engine.look(camera, true);
        await engine.set({ time, still: true });
        const copy = document.createElement('canvas');
        copy.width = width;
        copy.height = height;
        engine.draw();
        copy.getContext('2d').drawImage(holder, 0, 0, width, height);
        return copy;
    } catch {
        // Without WebGL the painted picture is used as it is.
        const image = new Image();
        image.src = PICTURES[time];
        await image.decode();
        const copy = document.createElement('canvas');
        copy.width = width;
        copy.height = height;
        const pen = copy.getContext('2d');
        const [x, y, w, h] = viewOf(camera, width, height);
        const [left, top, wide, tall] = [(-x / w) * width, (-y / h) * height, width / w, height / h];
        const sky = pen.createLinearGradient(0, top, 0, top + tall);
        skyStops(time).forEach(([place, colour]) => sky.addColorStop(place, colour));
        pen.fillStyle = sky;
        pen.fillRect(0, 0, width, height);
        pen.drawImage(image, left, top, wide, tall);
        return copy;
    } finally {
        engine?.stop();
        holder.remove();
    }
}
