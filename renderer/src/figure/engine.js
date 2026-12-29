import { everyFrame } from '../lib/frames';
import { makeProgram, makeSheet } from '../lib/gl';
import { FIRST, PERSON } from './shader';
import { blend, buildBody } from './skeleton';
import { poseAt } from './poses';
import { stillMoment } from './stills';

const CHANGE_MS = 800;
const ZOOM = 4.4;
const HALF = Math.PI / 180;
const BLOCK = 8;    // the quick look has one point for so many pixels
const REACH = 1.35; // no part of the body is farther from the middle than this, in metres
const MOST = 460000; // pixels; more would be too much work for a small graphics chip

/** Shows one person who does the stretches. */
export class FigureEngine {
    /** @param {{ onReady?: Function, onLost?: Function }} tell - as in the scenery */
    constructor(canvas, { onReady, onLost } = {}) {
        const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
        if (!gl) throw new Error('No WebGL');
        this.gl = gl;
        this.canvas = canvas;
        this.scale = 1;
        this.slow = 0;
        this.done = 0;
        this.ring = 1;
        this.begun = 0;
        canvas.addEventListener('webglcontextlost', () => { if (!this.stopped) { this.stop(); onLost?.(); } });
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(canvas);
        this.resize();
        this.ready = this.prepare(onReady);
    }

    async prepare(onReady) {
        this.programs = await Promise.all([makeProgram(this.gl, FIRST), makeProgram(this.gl, PERSON)]);
        if (this.stopped) return;
        this.last = performance.now();
        // The first moment is the one on the still picture, so nobody sees the change.
        this.begun = this.startedAt = this.last - stillMoment(this.move) * 1000;
        this.draw(this.last);
        this.rest = everyFrame((now) => {
            const passed = now - this.last;
            this.last = now;
            if (passed < 1000) this.slow = passed > 46 ? this.slow + 1 : Math.max(0, this.slow - 1);
            if (this.slow > 30 && this.scale > 0.45) { this.scale -= 0.2; this.slow = 0; this.resize(); }
            this.draw(now);
        });
        onReady?.();
    }

    resize() {
        const { canvas } = this;
        const box = canvas.getBoundingClientRect();
        const ratio = Math.min(1.35, window.devicePixelRatio, Math.sqrt(MOST / Math.max(1, box.width * box.height))) * this.scale;
        canvas.width = Math.max(2, Math.round(box.width * ratio));
        canvas.height = Math.max(2, Math.round(box.height * ratio));
        this.sheet?.free();
        this.sheet = makeSheet(this.gl, Math.ceil(canvas.width / BLOCK), Math.ceil(canvas.height / BLOCK), { smooth: false });
    }

    show(move) {
        if (move === this.move) return;
        const now = performance.now();
        this.before = this.move ? { move: this.move, startedAt: this.startedAt } : null;
        this.move = move;
        this.startedAt = now;
    }

    pose(now) {
        const at = (move, since) => poseAt(move, Math.max(0, (now - since) / 1000));
        const pose = at(this.move, this.startedAt);
        const part = (now - this.startedAt) / CHANGE_MS;
        if (part >= 1 || !this.before) return pose;
        const t = part * part * (3 - 2 * part);
        return blend(at(this.before.move, this.before.startedAt), pose, t);
    }

    draw(now) {
        if (!this.move || !this.programs || this.stopped) return;
        const { gl, canvas, sheet } = this;
        const pose = this.pose(now);
        const body = buildBody(pose);
        const { parts } = body;
        const list = (items) => new Float32Array(items.flat(3));
        const order = [parts.pelvis, parts.waist, parts.chest, parts.head];
        const arms = [body.armL, body.armR].flatMap((a) => [a.shoulder, a.elbow, a.wrist, a.tip]);
        const legs = [body.legL, body.legR].flatMap((l) => [l.top, l.knee, l.ankle, l.heel, l.toe]);

        // The camera moves a little around the person, so the body looks round.
        const angle = (pose.view + 5 * Math.sin((now - this.begun) / 2600)) * HALF;
        const tilt = 9 * HALF;
        const tall = 1.82 * pose.height + (1.16 - 1.82 * pose.height) * pose.close;
        const far = (Math.max(tall * 1.09, 1.25 / (canvas.width / canvas.height)) / 2) * ZOOM;
        const middle = [0, (tall / 2 - 0.045) * (1 - pose.close) + 1.265 * pose.close, 0];
        const ahead = [-Math.sin(angle) * Math.cos(tilt), -Math.sin(tilt), -Math.cos(angle) * Math.cos(tilt)];
        const right = [Math.cos(angle), 0, -Math.sin(angle)];
        const up = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];

        const start = ({ use, set }) => {
            use();
            set.whole('uZero', 0);
            set.two('uSize', canvas.width, canvas.height);
            set.two('uRange', far - REACH, far + REACH);
            set.three('uEye', middle.map((n, i) => n - ahead[i] * far));
            set.three('uAhead', ahead);
            set.three('uRight', right);
            set.three('uUp', up);
            set.one('uZoom', ZOOM);
            set.three('uAt', list(order.map(([at]) => at)));
            set.turns('uTurn', list(order.map(([, matrix]) => matrix)));
            set.three('uNeck', list(body.neck));
            set.three('uArm', list(arms));
            set.three('uLeg', list(legs));
        };
        const [first, person] = this.programs;
        start(first);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.target);
        gl.viewport(0, 0, sheet.width, sheet.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        start(person);
        const { set } = person;
        const feel = Array.from({ length: 4 }, (_, i) => body.feel[i] || { at: [0, 0, 0], power: 0 });
        set.one('uTime', (now / 1000) % 1000);
        set.one('uDone', this.done);
        set.one('uRing', this.ring);
        set.one('uClose', pose.close);
        set.four('uFeel', list(feel.map((f) => [...f.at, f.power])));
        set.ones('uFeelSize', feel.map((f) => (f.small ? 0.072 : 0.105)));
        gl.bindTexture(gl.TEXTURE_2D, sheet.texture);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    stop() {
        this.stopped = true;
        this.rest?.();
        this.observer.disconnect();
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
}
