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
let chat;

before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri('ai_data_delete_test');
    process.env.AI_ENABLED = 'true';

    const connection = require('../config/database/connection');
    await connection.mongoose.connection.asPromise();
    collections = connection.collections;
    chat = require('../config/ai/chat');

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
    process.env.AI_ENABLED = 'true';
    process.env.AI_DAILY_MESSAGE_LIMIT = '20';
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

const getStatus = (token) => fetch(`${baseUrl}/api/ai/status`, {
    headers: { cookie: `token=${token}` }
});

const postChat = (token, body) => fetch(`${baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `token=${token}` },
    body: JSON.stringify(body)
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
        deleted: { conversation: 1, calls: 2, chat_events: 1 }
    });

    assert.strictEqual(await count(collections.AiConversation, { user_id: a.user._id }), 0);
    assert.strictEqual(await count(collections.AiCall, { user_id: a.user._id }), 0);
    //Daily quota counters are ephemeral and survive: deleting them would drop reservations.
    assert.strictEqual(await count(collections.AiQuota, { user_id: a.user._id }), 1);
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
        deleted: { conversation: 0, calls: 0, chat_events: 0 }
    });
});

test('deletes while AI is switched off', async () => {
    const a = await makeUser('demo_a');
    await seedUser(a.user);
    process.env.AI_ENABLED = 'false';
    try {
        //The rest of the router is gone, but the wipe still works.
        assert.strictEqual((await getStatus(a.token)).status, 404);
        const response = await deleteData(a.token);
        assert.strictEqual(response.status, 200);
        assert.deepStrictEqual(await response.json(), {
            status: 'ok',
            deleted: { conversation: 1, calls: 2, chat_events: 1 }
        });
    } finally {
        process.env.AI_ENABLED = 'true';
    }
});

test('a wipe keeps today used count and the floor stops applying tomorrow', async () => {
    const a = await makeUser('demo_a');
    await seedUser(a.user);

    assert.strictEqual((await deleteData(a.token)).status, 200);

    const status = await (await getStatus(a.token)).json();
    assert.strictEqual(status.quota.used, 2, 'the wipe must not hand back quota');

    const today = new Date().toISOString().slice(0, 10);
    const stored = await collections.User.findById(a.user._id);
    assert.strictEqual(stored.ai_quota_floor.day, today);
    assert.strictEqual(stored.ai_quota_floor.used, 2);

    //A floor from an earlier day is ignored, so the new day starts clean.
    await collections.User.updateOne(
        { _id: a.user._id },
        { $set: { ai_quota_floor: { day: '2000-01-01', used: 19 } } }
    );
    const tomorrow = await (await getStatus(a.token)).json();
    assert.strictEqual(tomorrow.quota.used, 0);

    //Reservation honours the floor too: a full day refuses before reaching the provider.
    await collections.User.updateOne(
        { _id: a.user._id },
        { $set: { ai_quota_floor: { day: today, used: 20 } } }
    );
    const refused = await postChat(a.token, { message: 'hello', locale: 'en' });
    assert.strictEqual(refused.status, 429);
    assert.strictEqual((await refused.json()).error.code, 'quota_reached');
});

test('calls after a wipe add to the floor instead of restarting the count', async () => {
    const a = await makeUser('demo_a');
    const now = new Date();
    await collections.AiCall.insertMany(Array.from({ length: 19 }, () => ({
        user_id: a.user._id,
        status: 'ok',
        created_at: now
    })));

    assert.strictEqual((await deleteData(a.token)).status, 200);
    assert.strictEqual((await (await getStatus(a.token)).json()).quota.used, 19);

    //One completed turn after the wipe must land on top of the floor, not at one.
    await collections.AiCall.create({ user_id: a.user._id, status: 'ok', created_at: new Date() });
    assert.strictEqual((await (await getStatus(a.token)).json()).quota.used, 20);

    const refused = await postChat(a.token, { message: 'hello', locale: 'en' });
    assert.strictEqual(refused.status, 429);
    assert.strictEqual((await refused.json()).error.code, 'quota_reached');
});

test('a wipe keeps in-flight quota reservations', async () => {
    const a = await makeUser('demo_a');
    process.env.AI_DAILY_MESSAGE_LIMIT = '2';
    try {
        const config = require('../config/ai/config').readConfig();
        const user = await collections.User.findById(a.user._id);
        assert.ok(await chat.reserveQuota(user, config));
        assert.ok(await chat.reserveQuota(user, config));

        const response = await deleteData(a.token);
        assert.deepStrictEqual((await response.json()).deleted, {
            conversation: 0,
            calls: 0,
            chat_events: 0
        });
        //The row and its two reservations are still there, so a third turn is refused.
        assert.strictEqual(await count(collections.AiQuota, { user_id: a.user._id }), 1);
        const fresh = await collections.User.findById(a.user._id);
        assert.strictEqual(await chat.reserveQuota(fresh, config), null);
    } finally {
        process.env.AI_DAILY_MESSAGE_LIMIT = '20';
    }
});

test('removes string-keyed chat rows as well', async () => {
    const a = await makeUser('demo_a');
    await collections.UserEvent.collection.insertOne({
        user_id: String(a.user._id),
        type: 'chat_message',
        target_type: 'chat',
        target_id: String(a.user._id),
        day: '2026-12-08',
        created_at: new Date()
    });

    const response = await deleteData(a.token);
    assert.strictEqual(response.status, 200);
    assert.strictEqual((await response.json()).deleted.chat_events, 1);
    assert.strictEqual(
        await count(collections.UserEvent, { user_id: String(a.user._id), type: 'chat_message' }),
        0
    );
});

test('signed-out callers are refused', async () => {
    const response = await deleteData(null);
    assert.strictEqual(response.status, 401);
});
