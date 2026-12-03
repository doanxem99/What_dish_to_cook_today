//Saves toggle per user, dish and UTC day; history stays private to the caller's token.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'saved-events-secret';
process.env.AI_ENABLED = '1';

let mongod;
let mongoose;
let collections;
let server;
let base;
let ana;
let anaId;
let bao;
let dishA;
let dishB;

before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri('events_saved_test');
    const connection = require('../config/database/connection');
    await connection.mongoose.connection.asPromise();
    mongoose = connection.mongoose;
    collections = connection.collections;

    const router = require('../routes/api/ai');
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/ai', router);
    server = app.listen(0);
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;

    const role = await collections.Role.create({ name: 'user', description: 'User role' });
    const anaRow = await collections.User.create({ username: 'ana', email: 'ana@example.com', password: 'x', roles: [role._id] });
    const baoRow = await collections.User.create({ username: 'bao', email: 'bao@example.com', password: 'x', roles: [role._id] });
    ana = jwt.sign({ id: String(anaRow._id) }, process.env.JWT_SECRET);
    anaId = String(anaRow._id);
    bao = jwt.sign({ id: String(baoRow._id) }, process.env.JWT_SECRET);
});

after(async () => {
    if (server) server.close();
    const connection = require('../config/database/connection');
    await connection.mongoose.disconnect();
    if (mongod) await mongod.stop();
});

beforeEach(async () => {
    await Promise.all([
        collections.UserEvent.deleteMany({}),
        collections.Dish.deleteMany({}),
        collections.DishPost.deleteMany({})
    ]);
    dishA = await collections.Dish.create({ name: 'Pho Bo', name_vi: 'Phở bò' });
    dishB = await collections.Dish.create({ name: 'Green Curry', name_vi: 'Cà ri xanh' });
});

const call = async (token, method, path, body) => {
    const response = await fetch(base + path, {
        method,
        headers: { cookie: `token=${token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
};

const savedRows = async () => collections.UserEvent.collection.find({ type: 'dish_saved' }).toArray();

test('dish_saved toggles: the first call saves, the second unsaves, the third saves again', async () => {
    const first = await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });
    assert.strictEqual(first.status, 200);
    assert.strictEqual(first.body.saved, true);
    assert.strictEqual((await savedRows()).length, 1);

    const listed = await call(ana, 'GET', '/api/ai/events?type=dish_saved');
    assert.strictEqual(listed.status, 200);
    assert.strictEqual(listed.body.total, 1);
    assert.strictEqual(listed.body.rows[0].target_id, String(dishA._id));
    assert.strictEqual(listed.body.rows[0].type, 'dish_saved');
    assert.strictEqual(listed.body.rows[0].target_name, 'Pho Bo');

    const second = await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });
    assert.strictEqual(second.status, 200);
    assert.strictEqual(second.body.saved, false);
    assert.strictEqual((await savedRows()).length, 0);

    const third = await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });
    assert.strictEqual(third.status, 200);
    assert.strictEqual(third.body.saved, true);
    assert.strictEqual((await savedRows()).length, 1);
});

test('dish_saved rows are private to the caller token', async () => {
    await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });
    await call(bao, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishB._id) });
    //A second type for the same user must not leak into the saved list either
    await call(ana, 'POST', '/api/ai/events', { type: 'dish_cooked', target_id: String(dishB._id) });

    const anaSaved = await call(ana, 'GET', '/api/ai/events?type=dish_saved');
    assert.strictEqual(anaSaved.body.total, 1);
    assert.deepStrictEqual(anaSaved.body.rows.map(row => row.target_id), [String(dishA._id)]);
    assert.ok(anaSaved.body.rows.every(row => row.type === 'dish_saved'));

    const baoSaved = await call(bao, 'GET', '/api/ai/events?type=dish_saved');
    assert.strictEqual(baoSaved.body.total, 1);
    assert.deepStrictEqual(baoSaved.body.rows.map(row => row.target_id), [String(dishB._id)]);

    //No query parameter overrides the token: a caller cannot read another user's book
    const spoofed = await call(bao, 'GET', '/api/ai/events?type=dish_saved&user_id=ana');
    assert.deepStrictEqual(spoofed.body.rows.map(row => row.target_id), [String(dishB._id)]);

    const anaAll = await call(ana, 'GET', '/api/ai/events');
    assert.strictEqual(anaAll.body.total, 2);
    assert.deepStrictEqual(anaAll.body.rows.map(row => row.type).sort(), ['dish_cooked', 'dish_saved']);
});

test('target_id narrows the caller own rows and pageSize lifts the 25-row page', async () => {
    await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });
    await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishB._id) });
    await call(bao, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });

    const mine = await call(ana, 'GET', `/api/ai/events?type=dish_saved&target_id=${dishA._id}`);
    assert.strictEqual(mine.status, 200);
    assert.strictEqual(mine.body.total, 1);
    assert.deepStrictEqual(mine.body.rows.map(row => row.target_id), [String(dishA._id)]);

    //A target id still only searches the caller's own book
    const notMine = await call(bao, 'GET', `/api/ai/events?type=dish_saved&target_id=${dishB._id}`);
    assert.strictEqual(notMine.body.total, 0);

    const events = require('../config/ai/events');
    for (let index = 0; index < 30; index += 1) {
        await events.recordUserEvent({
            userId: anaId,
            type: 'dish_cooked',
            targetId: String(dishA._id),
            now: new Date(Date.UTC(2026, 0, 1 + index))
        });
    }

    const firstPage = await call(ana, 'GET', '/api/ai/events?type=dish_cooked');
    assert.strictEqual(firstPage.body.total, 30);
    assert.strictEqual(firstPage.body.rows.length, 25);

    const largerPage = await call(ana, 'GET', '/api/ai/events?type=dish_cooked&pageSize=100');
    assert.strictEqual(largerPage.body.total, 30);
    assert.strictEqual(largerPage.body.rows.length, 30);
});

test('unsaving removes every saved day for the dish, not only today', async () => {
    const userId = new mongoose.Types.ObjectId(anaId);
    await collections.UserEvent.collection.insertMany([
        {
            user_id: userId, type: 'dish_saved', target_type: 'dish', target_id: String(dishA._id),
            day: '2026-11-01', created_at: new Date('2026-11-01T08:00:00Z'),
            expires_at: new Date('2027-01-30T08:00:00Z')
        },
        {
            user_id: userId, type: 'dish_saved', target_type: 'dish', target_id: String(dishA._id),
            day: '2026-11-02', created_at: new Date('2026-11-02T08:00:00Z'),
            expires_at: new Date('2027-01-31T08:00:00Z')
        }
    ]);
    assert.strictEqual((await savedRows()).length, 2);

    //Today has no row yet, so a per-day unsave would insert one and answer saved:true
    const unsaved = await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });
    assert.strictEqual(unsaved.status, 200);
    assert.strictEqual(unsaved.body.saved, false);
    assert.strictEqual((await savedRows()).length, 0);
    assert.strictEqual((await call(ana, 'GET', '/api/ai/events?type=dish_saved')).body.total, 0);

    const savedAgain = await call(ana, 'POST', '/api/ai/events', { type: 'dish_saved', target_id: String(dishA._id) });
    assert.strictEqual(savedAgain.body.saved, true);
    assert.strictEqual((await savedRows()).length, 1);
});

test('an unknown event type stays rejected on both routes', async () => {
    for (const type of ['dish_shared', 'saved']) {
        const posted = await call(ana, 'POST', '/api/ai/events', { type, target_id: String(dishA._id) });
        assert.strictEqual(posted.status, 400);
        assert.strictEqual(posted.body.error.code, 'invalid_event');

        const listed = await call(ana, 'GET', `/api/ai/events?type=${type}`);
        assert.strictEqual(listed.status, 400);
        assert.strictEqual(listed.body.error.code, 'invalid_event');
    }
    assert.strictEqual((await savedRows()).length, 0);
});

test('dish_cooked remains insert-only', async () => {
    const first = await call(ana, 'POST', '/api/ai/events', { type: 'dish_cooked', target_id: String(dishA._id) });
    const second = await call(ana, 'POST', '/api/ai/events', { type: 'dish_cooked', target_id: String(dishA._id) });
    assert.strictEqual(first.status, 200);
    assert.strictEqual(second.status, 200);
    assert.strictEqual(second.body.saved, undefined);
    //Same day, same dish: the daily upsert keeps one row
    assert.strictEqual(await collections.UserEvent.countDocuments({ type: 'dish_cooked' }), 1);
});
