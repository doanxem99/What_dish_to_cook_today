const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
    readConfig,
    decideSchedule,
    runScheduleCheck,
    seedState,
    runPrune
} = require('../config/admin/thumb_cleanup_job');

const HOUR = 60 * 60 * 1000;

test('readConfig defaults to 30 days and 24 hours, and lets zero disable', () => {
    assert.deepStrictEqual(readConfig({}), { days: 30, hours: 24 });
    assert.deepStrictEqual(readConfig({ THUMB_CLEANUP_DAYS: '7', THUMB_CLEANUP_HOURS: '0' }), { days: 7, hours: 0 });
    assert.deepStrictEqual(readConfig({ THUMB_CLEANUP_DAYS: '-1', THUMB_CLEANUP_HOURS: 'x' }), { days: 30, hours: 24 });
});

test('decideSchedule waits a full interval, skips a busy queue and skips maintenance', () => {
    const base = { lastEnqueuedAt: null, intervalHours: 24, activeJob: false, maintenance: false };
    assert.strictEqual(decideSchedule({ ...base, now: 0 }), true);
    assert.strictEqual(decideSchedule({ ...base, now: 100, lastEnqueuedAt: 100 }), false);
    assert.strictEqual(decideSchedule({ ...base, now: HOUR, lastEnqueuedAt: 0 }), false);
    assert.strictEqual(decideSchedule({ ...base, now: 24 * HOUR, lastEnqueuedAt: 0 }), true);
    assert.strictEqual(decideSchedule({ ...base, now: 24 * HOUR, lastEnqueuedAt: 0, activeJob: true }), false);
    assert.strictEqual(decideSchedule({ ...base, now: 24 * HOUR, lastEnqueuedAt: 0, maintenance: true }), false);
    assert.strictEqual(decideSchedule({ ...base, now: 999 * HOUR, lastEnqueuedAt: 0, intervalHours: 0 }), false);
});

test('runScheduleCheck enqueues once per interval and remembers the time', async () => {
    const state = { lastEnqueuedAt: null };
    const enqueued = [];
    const options = {
        env: { THUMB_CLEANUP_DAYS: '9', THUMB_CLEANUP_HOURS: '24' },
        state,
        activeJob: false,
        maintenance: false,
        enqueue: async (days) => {
            const job = { type: 'thumb_cleanup', payload: { days } };
            enqueued.push(job);
            return job;
        }
    };

    const first = await runScheduleCheck({ ...options, now: 0 });
    assert.strictEqual(first.type, 'thumb_cleanup');
    assert.strictEqual(state.lastEnqueuedAt, 0);

    const sameTick = await runScheduleCheck({ ...options, now: 1000 });
    assert.strictEqual(sameTick, null);
    assert.strictEqual(enqueued.length, 1);

    const nextDay = await runScheduleCheck({ ...options, now: 24 * HOUR });
    assert.strictEqual(nextDay.type, 'thumb_cleanup');
    assert.strictEqual(enqueued.length, 2);
    assert.deepStrictEqual(enqueued.map(job => job.payload), [{ days: 9 }, { days: 9 }]);
});

test('runScheduleCheck does not enqueue while one is active or during maintenance', async () => {
    const state = { lastEnqueuedAt: null };
    let calls = 0;
    const options = {
        env: {},
        state,
        now: 0,
        enqueue: async () => {
            calls += 1;
            return { type: 'thumb_cleanup' };
        }
    };

    assert.strictEqual(await runScheduleCheck({ ...options, activeJob: true, maintenance: false }), null);
    assert.strictEqual(await runScheduleCheck({ ...options, activeJob: false, maintenance: true }), null);
    assert.strictEqual(calls, 0);
    assert.strictEqual(state.lastEnqueuedAt, null);
});

test('a restart within the interval waits; a stale row allows an immediate prune', async () => {
    const now = 100 * HOUR;
    const enqueued = [];
    const options = {
        env: { THUMB_CLEANUP_HOURS: '24' },
        activeJob: false,
        maintenance: false,
        enqueue: async () => {
            const job = { type: 'thumb_cleanup' };
            enqueued.push(job);
            return job;
        }
    };

    //Restart one hour after the last run: nothing is due.
    const fresh = { lastEnqueuedAt: null };
    await seedState(fresh, {
        now,
        findNewest: async () => ({ created_at: new Date(now - HOUR) })
    });
    assert.strictEqual(await runScheduleCheck({ ...options, now, state: fresh }), null);
    assert.strictEqual(enqueued.length, 0);

    //The last run is 30 h old: the first tick enqueues once.
    const stale = { lastEnqueuedAt: null };
    await seedState(stale, {
        now,
        findNewest: async () => ({ created_at: new Date(now - 30 * HOUR) })
    });
    assert.strictEqual((await runScheduleCheck({ ...options, now, state: stale })).type, 'thumb_cleanup');
    assert.strictEqual(enqueued.length, 1);
});

test('seedState falls back to now when no cleanup row exists', async () => {
    const state = { lastEnqueuedAt: null };
    const seeded = await seedState(state, { now: 5000, findNewest: async () => null });

    assert.strictEqual(seeded, 5000);
    assert.strictEqual(state.lastEnqueuedAt, 5000);
});

test('runPrune removes only expired cache files and reports bytes', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wdtct-thumbs-'));
    const now = Date.now();
    const old = new Date(now - 40 * 24 * HOUR);
    try {
        for (const name of ['old.webp', 'old.jpg', 'old.txt', 'new.webp']) {
            fs.writeFileSync(path.join(dir, name), 'xxxx');
            fs.utimesSync(path.join(dir, name), old, old);
        }
        fs.utimesSync(path.join(dir, 'new.webp'), new Date(now), new Date(now));

        const result = runPrune({ target: dir, days: 30, now });

        assert.deepStrictEqual(result, { removed: 2, bytes: 8 });
        assert.strictEqual(fs.existsSync(path.join(dir, 'old.webp')), false);
        assert.strictEqual(fs.existsSync(path.join(dir, 'old.jpg')), false);
        //A non-cache extension and a fresh file stay.
        assert.strictEqual(fs.existsSync(path.join(dir, 'old.txt')), true);
        assert.strictEqual(fs.existsSync(path.join(dir, 'new.webp')), true);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
