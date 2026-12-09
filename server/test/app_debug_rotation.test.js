const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { shouldRotate, planRotation, rotateFile, readLimits } = require('../config/debug/rotation');

test('shouldRotate crosses only at the configured limit and rejects bad values', () => {
    assert.strictEqual(shouldRotate(0, 100), false);
    assert.strictEqual(shouldRotate(99, 100), false);
    assert.strictEqual(shouldRotate(100, 100), true);
    assert.strictEqual(shouldRotate(101, 100), true);
    assert.strictEqual(shouldRotate(100, 0), false);
    assert.strictEqual(shouldRotate(Number.NaN, 100), false);
});

test('readLimits defaults to 5 MB and five files, and clamps bad input', () => {
    assert.deepStrictEqual(readLimits({}), { maxBytes: 5 * 1024 * 1024, keep: 5 });
    assert.deepStrictEqual(readLimits({ LOG_MAX_BYTES: '1024', LOG_KEEP: '2' }), { maxBytes: 1024, keep: 2 });
    assert.deepStrictEqual(readLimits({ LOG_MAX_BYTES: '-1', LOG_KEEP: '0' }), { maxBytes: 5 * 1024 * 1024, keep: 5 });
    assert.deepStrictEqual(readLimits({ LOG_MAX_BYTES: 'abc', LOG_KEEP: 'x' }), { maxBytes: 5 * 1024 * 1024, keep: 5 });
});

test('planRotation drops the oldest and shifts the rest before moving the live file', () => {
    const names = ['data.txt', 'data.txt.1', 'data.txt.2', 'data.txt.3', 'data.txt.4'];
    const plan = planRotation('data.txt', 3, names);

    assert.deepStrictEqual(plan.remove, ['data.txt.3', 'data.txt.4']);
    assert.deepStrictEqual(plan.moves, [
        { from: 'data.txt.2', to: 'data.txt.3' },
        { from: 'data.txt.1', to: 'data.txt.2' },
        { from: 'data.txt', to: 'data.txt.1' }
    ]);
});

test('rotateFile keeps exactly N numbered files and a bounded live file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdtct-log-'));
    const file = path.join(dir, 'data_debug.txt');
    try {
        fs.writeFileSync(file, 'live-payload');
        fs.writeFileSync(`${file}.1`, 'one');
        fs.writeFileSync(`${file}.2`, 'two');
        fs.writeFileSync(`${file}.3`, 'three');
        fs.writeFileSync(`${file}.4`, 'four');

        rotateFile(file, 3);

        assert.strictEqual(fs.readFileSync(`${file}.1`, 'utf8'), 'live-payload');
        assert.strictEqual(fs.readFileSync(`${file}.2`, 'utf8'), 'one');
        assert.strictEqual(fs.readFileSync(`${file}.3`, 'utf8'), 'two');
        assert.strictEqual(fs.existsSync(`${file}.4`), false);
        assert.strictEqual(fs.existsSync(file), false);

        //A fresh append starts a new live file, so the size resets below the limit.
        fs.writeFileSync(file, '');
        assert.strictEqual(fs.statSync(file).size, 0);
        const numbered = fs.readdirSync(dir).filter(name => /\.\d+$/.test(name));
        assert.strictEqual(numbered.length, 3);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
