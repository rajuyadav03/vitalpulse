const test = require('node:test');
const assert = require('node:assert/strict');
const { MOVES } = require('../services/moves');

test('the break screen always has a stretch to show, even when the clock jumps', async () => {
    const { breakProgress } = await import('../renderer/src/lib/breakProgress.js');
    for (const left of [9999, 120.001, 120, 80, 79.9, 1, 0, -50]) {
        const { index, done, part } = breakProgress(left, 120, 3);
        assert.ok(index >= 0 && index <= 2, `left ${left}`);
        assert.ok(done >= 0 && done <= 1);
        assert.ok(part >= 0 && part <= 1);
    }
    assert.equal(breakProgress(79, 120, 3).index, 1);
    assert.equal(breakProgress(10, 120, 3).index, 2);
    assert.equal(breakProgress(10, 20, 0).index, 0);
});

test('the figure can show every stretch, and its hands and feet stay on the body', async () => {
    const { POSES, poseAt } = await import('../renderer/src/figure/poses.js');
    const { buildBody } = await import('../renderer/src/figure/skeleton.js');
    const far = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
    for (const { id } of MOVES) {
        if (id === 'breathe') continue; // shown as a growing light
        assert.ok(POSES[id], `no movement for ${id}`);
        for (let t = 0; t < 16; t += 0.25) {
            const body = buildBody(poseAt(id, t));
            for (const arm of [body.armL, body.armR]) {
                assert.ok(Math.abs(far(arm.shoulder, arm.elbow) - 0.27) < 0.002, `${id} ${t}: upper arm`);
                assert.ok(Math.abs(far(arm.elbow, arm.wrist) - 0.245) < 0.002, `${id} ${t}: lower arm`);
            }
            for (const leg of [body.legL, body.legR]) {
                assert.ok(Math.abs(far(leg.top, leg.knee) - 0.42) < 0.002, `${id} ${t}: thigh`);
                assert.ok(leg.heel[1] > 0 && leg.toe[1] > 0, `${id} ${t}: a foot is under the floor`);
            }
            for (const { at, power } of body.feel) assert.ok(at.every(Number.isFinite) && power >= 0 && power <= 1.001, `${id} ${t}: feel`);
        }
    }
});

test('no window shape shows more than the painted scenery', async () => {
    const { PAGES, BREAKS, viewOf } = await import('../renderer/src/scene/camera.js');
    const inside = ([x, y, w, h], covered, name) => {
        assert.ok(x >= 0 && y >= 0 && x + w <= 1.0001, name);
        assert.ok(y + h * covered <= 1.0001, `${name}: below the picture`);
    };
    for (const [width, height] of [[880, 600], [1000, 1300], [1200, 648], [1600, 900], [2560, 1080], [3840, 2160], [900, 2000]]) {
        const today = Math.min(520, Math.max(316, 0.42 * height, 0.24 * width)) + 40;
        for (const [page, look] of Object.entries(PAGES)) {
            const whole = ['setup', 'focus', 'running'].includes(page);
            const sheet = page === 'today' ? today : 188;
            inside(viewOf(look(sheet), width, height), whole ? 1 : (sheet + 48) / height, `${page} ${width}x${height}`);
        }
        for (const [kind, views] of Object.entries(BREAKS)) for (const view of views) inside(viewOf(view, width, height), 1, `${kind} break ${width}x${height}`);
    }
});
