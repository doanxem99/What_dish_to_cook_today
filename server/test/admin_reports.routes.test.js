const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');

process.env.JWT_SECRET = 'test-secret';

const COMMENT_ID = '64b000000000000000000201';
const POST_ID = '64b000000000000000000202';
const NEXT_POST_ID = '64b000000000000000000203';
const REPORT_ID = '64b000000000000000000301';
const SECOND_REPORT_ID = '64b000000000000000000302';

//Stub the database module so the admin router can load without MongoDB
const connectionPath = require.resolve('../config/database/connection');
const state = {
    admin: true,
    list: [],
    reports: new Map(),
    commentUpdates: [],
    postUpdates: [],
    dishUpdates: [],
    statusUpdates: [],
    audits: [],
    deletes: []
};

//The route delegates row removal to the indexer; this stub records the call.
const embeddingsPath = require.resolve('../config/ai/embeddings');
require.cache[embeddingsPath] = {
    id: embeddingsPath,
    filename: embeddingsPath,
    loaded: true,
    exports: {
        //Admin hides remove only the exact rows; a related-row cascade is for a whole dish.
        deleteTargetRows: async (targetType, targetId) => {
            state.deletes.push({ target_type: targetType, target_id: String(targetId) });
            return { deleted: 1 };
        }
    }
};

const rowsWith = (rows) => ({ sort: () => ({ limit: async () => rows }) });
const selectRows = (rows) => ({ select: async () => rows });

require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: { Types: { ObjectId: { isValid: (value) => /^[a-f0-9]{24}$/i.test(String(value)) } } },
        collections: {
            User: {
                findOne: () => ({
                    populate: async () => ({
                        _id: 'u1',
                        username: 'boss',
                        email: 'boss@example.com',
                        roles: [state.admin ? 'r1' : 'r2'],
                        is_disabled: false
                    })
                }),
                find: () => selectRows([]),
                countDocuments: async () => 1
            },
            Role: { find: async () => [{ name: state.admin ? 'admin' : 'user' }] },
            AuditLog: {
                create: async (doc) => {
                    state.audits.push(doc);
                    return doc;
                }
            },
            Report: {
                find: (filter) => {
                    state.lastFilter = filter;
                    return rowsWith(state.list);
                },
                findById: async (id) => state.reports.get(String(id)) || null,
                updateMany: async (filter, update) => {
                    state.statusUpdates.push({ filter, update });
                    return { matchedCount: 1 };
                }
            },
            Comment: {
                findById: async () => ({ _id: COMMENT_ID, dish_post_id: POST_ID }),
                find: () => selectRows([{ _id: COMMENT_ID, body: 'Buy my pills now' }]),
                updateOne: async (filter, update) => {
                    state.commentUpdates.push({ filter, update });
                    return { matchedCount: 1 };
                }
            },
            DishPost: {
                find: () => selectRows([{ _id: POST_ID, name: 'Pho post', dish_id: 'd1', user_id: 'u2' }]),
                findById: async (id) => (String(id) === POST_ID
                    ? { _id: POST_ID, dish_id: 'd1', is_best_post: true }
                    : null),
                updateOne: async (filter, update) => {
                    state.postUpdates.push({ filter, update });
                    return { matchedCount: 1 };
                },
                findOne: () => ({ sort: async () => ({ _id: NEXT_POST_ID, points: 5 }) })
            },
            Dish: {
                find: () => selectRows([{ _id: 'd1', name: 'Phở' }]),
                findByIdAndUpdate: async (id, update) => {
                    state.dishUpdates.push({ id, update });
                    return update;
                }
            }
        }
    }
};

const admin = require('../routes/api/admin');

async function call(method, path) {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/admin', admin);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin${path}`, {
            method,
            headers: { cookie: `token=${jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { expiresIn: 60 })}` }
        });
        const text = await response.text();
        return { status: response.status, body: text ? JSON.parse(text) : null };
    } finally {
        server.close();
    }
}

const reset = function() {
    state.admin = true;
    state.list = [];
    state.reports = new Map();
    state.commentUpdates = [];
    state.postUpdates = [];
    state.dishUpdates = [];
    state.statusUpdates = [];
    state.audits = [];
    state.deletes = [];
};

test('the report queue is admin-only', async () => {
    reset();
    state.admin = false;

    const { status } = await call('GET', '/reports');

    assert.strictEqual(status, 403);
});

test('the queue groups reports per target and names the target', async () => {
    reset();
    state.list = [
        {
            _id: REPORT_ID, target_type: 'comment', target_id: COMMENT_ID,
            reason: 'spam', note: 'ads', status: 'open', created_at: new Date()
        },
        {
            _id: SECOND_REPORT_ID, target_type: 'comment', target_id: COMMENT_ID,
            reason: 'abuse', note: '', status: 'open', created_at: new Date(Date.now() - 1000)
        }
    ];

    const { status, body } = await call('GET', '/reports?status=open');

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(state.lastFilter, { status: 'open' });
    assert.strictEqual(body.total, 1);
    assert.strictEqual(body.rows.length, 1);
    assert.strictEqual(body.rows[0].id, REPORT_ID);
    assert.strictEqual(body.rows[0].reporters, 2);
    assert.strictEqual(body.rows[0].target_type, 'comment');
    assert.ok(body.rows[0].target_label.includes('Buy my pills'));
    //The queue never exposes who reported what; only the count is public to admins
    assert.strictEqual(JSON.stringify(body).includes('reporter_id'), false);
    assert.strictEqual(JSON.stringify(body).includes('ana'), false);
});

test('hide marks the comment, closes its reports and audits the action', async () => {
    reset();
    state.list = [];
    state.reports.set(REPORT_ID, {
        _id: REPORT_ID, target_type: 'comment', target_id: COMMENT_ID, status: 'open'
    });

    const { status, body } = await call('POST', `/reports/${REPORT_ID}/hide`);

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body, { status: 'hidden', target_type: 'comment', target_id: COMMENT_ID });
    assert.deepStrictEqual(state.commentUpdates, [
        { filter: { _id: COMMENT_ID }, update: { $set: { hidden: true } } }
    ]);
    assert.deepStrictEqual(state.statusUpdates[0].filter, { target_type: 'comment', target_id: COMMENT_ID });
    assert.deepStrictEqual(state.statusUpdates[0].update.$set.status, 'hidden');
    //The parent post and its dish can no longer be quoted by the assistant
    assert.deepStrictEqual(state.deletes, [
        { target_type: 'dish_post', target_id: POST_ID },
        { target_type: 'dish', target_id: 'd1' }
    ]);
    assert.ok(state.audits.some(row => row.action === 'report.hide'
        && row.target_type === 'comment' && row.target_id === COMMENT_ID));
});

test('hiding a best dish post moves the dish best post and audits the post', async () => {
    reset();
    state.reports.set(REPORT_ID, {
        _id: REPORT_ID, target_type: 'dish_post', target_id: POST_ID, status: 'open'
    });

    const { status, body } = await call('POST', `/reports/${REPORT_ID}/hide`);

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body, { status: 'hidden', target_type: 'dish_post', target_id: POST_ID });
    assert.deepStrictEqual(state.postUpdates[0], {
        filter: { _id: POST_ID },
        update: { $set: { hidden: true, is_best_post: false } }
    });
    assert.deepStrictEqual(state.dishUpdates, [{ id: 'd1', update: { best_post_id: NEXT_POST_ID } }]);
    assert.deepStrictEqual(state.deletes, [
        { target_type: 'dish_post', target_id: POST_ID },
        { target_type: 'dish', target_id: 'd1' }
    ]);
    assert.ok(state.audits.some(row => row.action === 'report.hide'
        && row.target_type === 'dish_post' && row.target_id === POST_ID));
});

test('dismiss closes the reports and leaves the content visible', async () => {
    reset();
    state.reports.set(REPORT_ID, {
        _id: REPORT_ID, target_type: 'comment', target_id: COMMENT_ID, status: 'open'
    });

    const { status, body } = await call('POST', `/reports/${REPORT_ID}/dismiss`);

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body, { status: 'dismissed', target_type: 'comment', target_id: COMMENT_ID });
    assert.deepStrictEqual(state.commentUpdates, []);
    assert.deepStrictEqual(state.deletes, []);
    assert.deepStrictEqual(state.statusUpdates[0].update.$set.status, 'dismissed');
    assert.ok(state.audits.some(row => row.action === 'report.dismiss'));
});

test('an unknown or malformed report id is 404', async () => {
    reset();

    const unknown = await call('POST', '/reports/64b00000000000000000dead/hide');
    const malformed = await call('POST', '/reports/not-an-id/dismiss');

    assert.strictEqual(unknown.status, 404);
    assert.strictEqual(malformed.status, 404);
    assert.strictEqual(state.statusUpdates.length, 0);
});
