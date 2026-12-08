//DELETE /api/ai/data must remove exactly the caller's AI rows and leave everything else.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test-secret';

const DISH_ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const INGREDIENT_ID = 'cccccccccccccccccccccccc';
const POST_ID = 'bbbbbbbbbbbbbbbbbbbbbbbb';

let mongod;
let collections;
let httpServer;
let baseUrl;

before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri('ai_data_delete_test');
    process.env.AI_ENABLED = 'true';

    const connection = require('../config/database/connection');
    await connection.mongoose.connection.asPromise();
    collections = connection.collections;

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/ai', require('../routes/api/ai'));

    httpServer = app.listen(0);
    await once(httpServer, 'listening');
    baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
    if (httpServer) httpServer.close();
    const connection = require('../config/database/connection');
    await connection.mongoose.disconnect();
    if (mongod) await mongod.stop();
});

beforeEach(async () => {
    await Promise.all([
        collections.User.deleteMany({}),
        collections.AiConversation.deleteMany({}),
        collections.AiCall.deleteMany({}),
        collections.AiQuota.deleteMany({}),
        collections.UserEvent.deleteMany({}),
        collections.Vote.deleteMany({}),
        collections.Comment.deleteMany({})
    ]);
});

const makeUser = async (name) => {
    const user = await collections.User.create({
        username: name,
        email: `${name}@example.com`,
        password: bcrypt.hashSync('pass', 10),
        roles: []
    });
    return {
        user,
        token: jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: 60 })
    };
};

//Every kind the endpoint owns, plus the cooking history and social rows it must not touch.
const seedUser = async (user) => {
    const now = new Date();
    await collections.AiConversation.create({
        user_id: user._id,
        session_id: `session-${user._id}`,
        messages: [{ role: 'user', content: 'hello', created_at: now }],
        updated_at: now
    });
    await collections.AiCall.create([
        { user_id: user._id, status: 'ok', created_at: now },
        { user_id: user._id, status: 'ok', created_at: now }
    ]);
    await collections.AiQuota.create({ user_id: user._id, day: '2026-12-08', reserved: 0, created_at: now });
    await collections.UserEvent.collection.insertMany([
        { user_id: user._id, type: 'chat_message', target_type: 'chat', target_id: String(user._id), day: '2026-12-08', created_at: now },
        { user_id: user._id, type: 'dish_cooked', target_type: 'dish', target_id: DISH_ID, day: '2026-12-08', created_at: now },
        { user_id: user._id, type: 'dish_viewed', target_type: 'dish', target_id: DISH_ID, day: '2026-12-08', created_at: now },
        { user_id: user._id, type: 'ingredient_picked', target_type: 'ingredient', target_id: INGREDIENT_ID, day: '2026-12-08', created_at: now },
        { user_id: user._id, type: 'dish_saved', target_type: 'dish', target_id: DISH_ID, day: '2026-12-08', created_at: now }
    ]);
    await collections.Vote.create({ user_id: String(user._id), dish_post_id: POST_ID, date_time: now });
    await collections.Comment.create({ user_id: String(user._id), dish_post_id: POST_ID, body: 'nice', date_time: now });
};

const deleteData = (token) => fetch(`${baseUrl}/api/ai/data`, {
    method: 'DELETE',
    headers: token ? { cookie: `token=${token}` } : {}
});

const count = (model, filter) => model.countDocuments(filter);

test('deletes the caller AI rows only and keeps cooking history, votes and comments', async () => {
    const a = await makeUser('demo_a');
    const b = await makeUser('demo_b');
    await seedUser(a.user);
    await seedUser(b.user);

    const response = await deleteData(a.token);
    assert.strictEqual(response.status, 200);
    assert.deepStrictEqual(await response.json(), {
        status: 'ok',
        deleted: { conversation: 1, calls: 2, quota: 1, chat_events: 1 }
    });

    assert.strictEqual(await count(collections.AiConversation, { user_id: a.user._id }), 0);
    assert.strictEqual(await count(collections.AiCall, { user_id: a.user._id }), 0);
    assert.strictEqual(await count(collections.AiQuota, { user_id: a.user._id }), 0);
    assert.strictEqual(await count(collections.UserEvent, { user_id: a.user._id, type: 'chat_message' }), 0);

    // Cooking history and the social trail survive the wipe.
    for (const type of ['dish_cooked', 'dish_viewed', 'ingredient_picked', 'dish_saved']) {
        assert.strictEqual(await count(collections.UserEvent, { user_id: a.user._id, type }), 1, type);
    }
    assert.strictEqual(await count(collections.Vote, { user_id: String(a.user._id) }), 1);
    assert.strictEqual(await count(collections.Comment, { user_id: String(a.user._id) }), 1);

    //The other account keeps everything.
    assert.strictEqual(await count(collections.AiConversation, { user_id: b.user._id }), 1);
    assert.strictEqual(await count(collections.AiCall, { user_id: b.user._id }), 2);
    assert.strictEqual(await count(collections.AiQuota, { user_id: b.user._id }), 1);
    assert.strictEqual(await count(collections.UserEvent, { user_id: b.user._id, type: 'chat_message' }), 1);
});

test('a second delete answers zeros instead of failing', async () => {
    const a = await makeUser('demo_a');
    await seedUser(a.user);

    assert.strictEqual((await deleteData(a.token)).status, 200);
    const second = await deleteData(a.token);
    assert.strictEqual(second.status, 200);
    assert.deepStrictEqual(await second.json(), {
        status: 'ok',
        deleted: { conversation: 0, calls: 0, quota: 0, chat_events: 0 }
    });
});

test('signed-out callers are refused', async () => {
    const response = await deleteData(null);
    assert.strictEqual(response.status, 401);
});
