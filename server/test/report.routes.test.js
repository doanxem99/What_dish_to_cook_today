const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');

process.env.JWT_SECRET = 'test-secret';

const COMMENT_ID = '64b000000000000000000101';
const POST_ID = '64b000000000000000000102';

//Stub the database module so the router can load without MongoDB
const connectionPath = require.resolve('../config/database/connection');
const state = {
    commentExists: true,
    postExists: true,
    existing: null,
    created: [],
    duplicateOnCreate: false,
    lastFindOne: null
};

require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: {},
        collections: {
            User: {
                findOne: () => ({ populate: async () => ({ _id: 'u1', username: 'ana', roles: ['r1'], is_disabled: false }) })
            },
            Role: { find: async () => [{ name: 'user' }] },
            Comment: {
                findById: async () => (state.commentExists ? { _id: COMMENT_ID, user_id: 'u9', body: 'spam' } : null)
            },
            DishPost: {
                findById: async () => (state.postExists ? { _id: POST_ID, dish_id: 'd1', is_best_post: false } : null)
            },
            Report: {
                findOne: async (filter) => {
                    state.lastFindOne = filter;
                    if (state.existing) {
                        return state.existing;
                    }
                    return state.created.find(row => row.reporter_id === filter.reporter_id
                        && row.target_type === filter.target_type
                        && row.target_id === filter.target_id) || null;
                },
                create: async (doc) => {
                    if (state.duplicateOnCreate) {
                        const error = new Error('duplicate key');
                        error.code = 11000;
                        throw error;
                    }
                    state.created.push(doc);
                    return { _id: 'r-new', ...doc };
                }
            }
        }
    }
};

const report = require('../routes/api/report');

async function call(body, withToken = true) {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/report', report);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const headers = { 'content-type': 'application/json' };
        if (withToken) {
            headers.cookie = `token=${jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { expiresIn: 60 })}`;
        }
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/report`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
        });
        return { status: response.status, body: await response.json() };
    } finally {
        server.close();
    }
}

const valid = () => ({ target_type: 'comment', target_id: COMMENT_ID, reason: 'spam' });

test('a report needs a session', async () => {
    const { status } = await call(valid(), false);

    assert.strictEqual(status, 401);
    assert.strictEqual(state.created.length, 0);
});

test('a report rejects an unknown type, reason, target id or a long note', async () => {
    const wrongType = await call({ ...valid(), target_type: 'user' });
    const wrongReason = await call({ ...valid(), reason: 'boring' });
    const wrongId = await call({ ...valid(), target_id: 'not-an-id' });
    const longNote = await call({ ...valid(), note: 'x'.repeat(501) });

    assert.strictEqual(wrongType.status, 400);
    assert.strictEqual(wrongReason.status, 400);
    assert.strictEqual(wrongId.status, 400);
    assert.strictEqual(longNote.status, 400);
    assert.strictEqual(state.created.length, 0);
});

test('a report for a missing comment or post is 404 and writes nothing', async () => {
    state.commentExists = false;
    const missingComment = await call(valid());
    state.commentExists = true;

    state.postExists = false;
    const missingPost = await call({ ...valid(), target_type: 'dish_post', target_id: POST_ID });
    state.postExists = true;

    assert.strictEqual(missingComment.status, 404);
    assert.strictEqual(missingPost.status, 404);
    assert.strictEqual(state.created.length, 0);
});

test('a new report stores the reporter, reason and open status and answers only ok', async () => {
    const { status, body } = await call({ ...valid(), note: ' repeated ads ' });

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body, { status: 'ok' });
    assert.strictEqual(state.created.length, 1);
    const stored = state.created[0];
    assert.strictEqual(stored.target_type, 'comment');
    assert.strictEqual(stored.target_id, COMMENT_ID);
    assert.strictEqual(stored.reporter_id, 'u1');
    assert.strictEqual(stored.reason, 'spam');
    assert.strictEqual(stored.note, 'repeated ads');
    assert.strictEqual(stored.status, 'open');
    assert.ok(stored.created_at instanceof Date);
});

test('a second report by the same user returns the existing report as ok', async () => {
    state.created.length = 0;
    state.existing = { _id: 'r-old', reporter_id: 'u1', status: 'open' };

    const { status, body } = await call({ ...valid(), reason: 'abuse' });

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body, { status: 'ok' });
    //Dedupe happens before insert, so the queue never holds two rows for one reporter
    assert.strictEqual(state.created.length, 0);
    state.existing = null;
});

test('a concurrent duplicate insert still answers ok', async () => {
    state.created.length = 0;
    state.duplicateOnCreate = true;

    const { status, body } = await call(valid());

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body, { status: 'ok' });
    state.duplicateOnCreate = false;
});

test('upper and lower case spellings of one id produce one report', async () => {
    state.created.length = 0;
    state.existing = null;

    const upper = await call({ ...valid(), target_id: COMMENT_ID.toUpperCase() });
    const lower = await call(valid());

    assert.strictEqual(upper.status, 200);
    assert.strictEqual(lower.status, 200);
    assert.strictEqual(state.created.length, 1);
    //Validated, deduped and stored in one spelling so the unique index holds
    assert.strictEqual(state.created[0].target_id, COMMENT_ID);
    assert.strictEqual(state.lastFindOne.target_id, COMMENT_ID);
});
