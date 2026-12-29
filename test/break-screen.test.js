const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// The function lives in a page file, so take only its text.
const source = fs.readFileSync(path.join(__dirname, '../renderer/src/components/Figure.jsx'), 'utf8');
const breakProgress = new Function(`${source.match(/function breakProgress[\s\S]*?\n}/)[0]}; return breakProgress;`)();

test('the break screen always has a stretch to show, even when the clock jumps', () => {
    for (const left of [9999, 120.001, 120, 80, 79.9, 1, 0, -50]) {
        const { index, done } = breakProgress(left, 120, 3);
        assert.ok(index >= 0 && index <= 2, `left ${left}`);
        assert.ok(done >= 0 && done <= 1);
    }
    assert.equal(breakProgress(79, 120, 3).index, 1);
    assert.equal(breakProgress(10, 120, 3).index, 2);
    assert.equal(breakProgress(10, 20, 0).index, 0);
});
