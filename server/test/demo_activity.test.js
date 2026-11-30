const test = require('node:test');
const assert = require('node:assert');
const activity = require('../config/demo/activity');

const SAFE_ENV = {
    NODE_ENV: 'development',
    MONGODB_URI: 'mongodb://localhost:27017/what_dish_to_cook_today_demo',
    DEMO_ACTIVITY: 'yes'
};

test('guard refuses a production run', () => {
    const result = activity.checkAllowance({
        env: { ...SAFE_ENV, NODE_ENV: 'PRODUCTION' },
        argv: ['--confirm']
    });

    assert.strictEqual(result.ok, false);
    assert.ok(result.reasons.some(reason => /production/i.test(reason)));
});

test('the documented dev escape allows a production-shaped local stack', () => {
    const result = activity.checkAllowance({
        env: { ...SAFE_ENV, NODE_ENV: 'production', MONGODB_URI: 'mongodb://mongo:27017/what_dish_to_cook_today', DEMO_ACTIVITY_ESCAPE: 'yes' },
        argv: ['--confirm']
    });
    assert.deepStrictEqual(result, { ok: true, reasons: [] });
});

test('the escape does not bypass the two explicit switches', () => {
    const noConfirm = activity.checkAllowance({
        env: { ...SAFE_ENV, DEMO_ACTIVITY_ESCAPE: 'yes' },
        argv: []
    });
    assert.strictEqual(noConfirm.ok, false);
    assert.ok(noConfirm.reasons.some(reason => /--confirm/.test(reason)));

    const noFlag = activity.checkAllowance({
        env: { ...SAFE_ENV, DEMO_ACTIVITY: '', DEMO_ACTIVITY_ESCAPE: 'yes' },
        argv: ['--confirm']
    });
    assert.ok(noFlag.reasons.some(reason => /DEMO_ACTIVITY=yes/.test(reason)));
});

test('guard refuses without DEMO_ACTIVITY=yes', () => {
    const missing = activity.checkAllowance({ env: { ...SAFE_ENV, DEMO_ACTIVITY: '' }, argv: ['--confirm'] });
    const notYes = activity.checkAllowance({ env: { ...SAFE_ENV, DEMO_ACTIVITY: '1' }, argv: ['--confirm'] });

    assert.strictEqual(missing.ok, false);
    assert.ok(missing.reasons.some(reason => /DEMO_ACTIVITY=yes/.test(reason)));
    assert.strictEqual(notYes.ok, false);
});

test('guard refuses without --confirm', () => {
    const result = activity.checkAllowance({ env: SAFE_ENV, argv: [] });

    assert.strictEqual(result.ok, false);
    assert.ok(result.reasons.some(reason => /--confirm/.test(reason)));
});

test('guard refuses a database name without demo or test', () => {
    const result = activity.checkAllowance({
        env: { ...SAFE_ENV, MONGODB_URI: 'mongodb://localhost:27017/what_dish_to_cook_today' },
        argv: ['--confirm']
    });

    assert.strictEqual(result.ok, false);
    assert.ok(result.reasons.some(reason => /demo or test/.test(reason)));
});

test('guard accepts a demo or test database with both switches', () => {
    assert.deepStrictEqual(activity.checkAllowance({ env: SAFE_ENV, argv: ['--confirm'] }), { ok: true, reasons: [] });
    assert.strictEqual(activity.checkAllowance({
        env: { ...SAFE_ENV, MONGODB_URI: 'mongodb://localhost:27017/wdtct_test?authSource=admin' },
        argv: ['--confirm']
    }).ok, true);
});

test('database name is read from the URI path, not the query', () => {
    assert.strictEqual(activity.databaseNameOf('mongodb://h:1/demo_activity?authSource=admin'), 'demo_activity');
    assert.strictEqual(activity.databaseNameOf('mongodb+srv://h/demo_activity'), 'demo_activity');
    assert.strictEqual(activity.databaseNameOf('mongodb://h:1'), '');
    assert.strictEqual(activity.databaseNameOf(''), '');
});

test('clean accepts only the five demo accounts', () => {
    assert.deepStrictEqual(activity.DEMO_USERNAMES, ['demo_a', 'demo_b', 'demo_c', 'demo_d', 'demo_e']);
    for (const name of activity.DEMO_USERNAMES) {
        assert.strictEqual(activity.isDemoUsername(name), true);
    }
    assert.strictEqual(activity.isDemoUsername('moonshine@gmail.com'), false);
    assert.strictEqual(activity.isDemoUsername('demo_x'), false);
    assert.strictEqual(activity.isDemoUsername(''), false);

    assert.deepStrictEqual(
        activity.demoAccounts(['demo_a', 'moonshine@gmail.com', 'demo_e', 'demo_x']),
        ['demo_a', 'demo_e']
    );
    assert.deepStrictEqual(activity.cleanQuery(), { username: { $in: ['demo_a', 'demo_b', 'demo_c', 'demo_d', 'demo_e'] } });
});
