const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');

process.env.JWT_SECRET = 'rate-limit-test-secret';

const { createLimiters, RULES } = require('../config/security/rate_limit');

const HOUR = 60 * 60 * 1000;

test('each class carries the agreed window, limit and key', () => {
    assert.deepStrictEqual(RULES, {
        auth: { windowMs: 15 * 60 * 1000, limit: 20, key: 'ip' },
        signup: { windowMs: HOUR, limit: 5, key: 'ip' },
        password: { windowMs: HOUR, limit: 10, key: 'user' },
        comment: { windowMs: HOUR, limit: 30, key: 'user' },
        upload: { windowMs: HOUR, limit: 40, key: 'ip' },
        ai: { windowMs: HOUR, limit: 30, key: 'ip' },
        report: { windowMs: HOUR, limit: 20, key: 'user' },
        global: { windowMs: 60 * 1000, limit: 600, key: 'ip' }
    });
});

//A store with an injected clock, so a window can be crossed without waiting.
function fakeStore(windowMs, clock) {
    const hits = new Map();
    return {
        init() {},
        async increment(key) {
            const existing = hits.get(key);
            const entry = existing && clock.now < existing.resetTime.getTime()
                ? existing
                : { totalHits: 0, resetTime: new Date(clock.now + windowMs) };
            entry.totalHits += 1;
            hits.set(key, entry);
            return { totalHits: entry.totalHits, resetTime: entry.resetTime };
        },
        async decrement(key) {
            const entry = hits.get(key);
            if (entry) {
                entry.totalHits = Math.max(0, entry.totalHits - 1);
            }
        },
        async resetKey(key) {
            hits.delete(key);
        }
    };
}

async function startApp(limiters, routes) {
    const app = express();
    app.use(cookieParser());
    app.use(limiters.global);
    routes(app);
    app.use((req, res) => res.status(404).send({ isSuccess: false, detail: 'not found' }));

    const server = app.listen(0);
    await once(server, 'listening');
    return {
        server,
        baseUrl: `http://127.0.0.1:${server.address().port}`
    };
}

function tokenFor(id) {
    return 'token=' + jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

test('a key passes the limit, then answers 429 until the window resets', async () => {
    //Retry-After compares resetTime with the real clock, so the fake clock starts there.
    const clock = { now: Date.now() };
    const limiters = createLimiters({
        storeFor: (name, windowMs) => fakeStore(windowMs, clock),
        overrides: { auth: { windowMs: 60_000, limit: 2 } }
    });
    const { server, baseUrl } = await startApp(limiters, (app) => {
        app.get('/auth', limiters.auth, (req, res) => res.send({ ok: true }));
    });

    try {
        assert.strictEqual((await fetch(`${baseUrl}/auth`)).status, 200);
        assert.strictEqual((await fetch(`${baseUrl}/auth`)).status, 200);
        const blocked = await fetch(`${baseUrl}/auth`);
        assert.strictEqual(blocked.status, 429);
        assert.match(blocked.headers.get('retry-after'), /^\d+$/);

        clock.now += 60_000;
        assert.strictEqual((await fetch(`${baseUrl}/auth`)).status, 200);
    } finally {
        server.close();
    }
});

test('a user key isolates one account from another on the same IP', async () => {
    const clock = { now: Date.now() };
    const limiters = createLimiters({
        storeFor: (name, windowMs) => fakeStore(windowMs, clock),
        overrides: { comment: { windowMs: HOUR, limit: 2 } }
    });
    const { server, baseUrl } = await startApp(limiters, (app) => {
        app.post('/comment', limiters.comment, (req, res) => res.send({ ok: true }));
    });
    const ana = { cookie: tokenFor('user-a') };
    const bob = { cookie: tokenFor('user-b') };

    try {
        assert.strictEqual((await fetch(`${baseUrl}/comment`, { method: 'POST', headers: ana })).status, 200);
        assert.strictEqual((await fetch(`${baseUrl}/comment`, { method: 'POST', headers: ana })).status, 200);
        assert.strictEqual((await fetch(`${baseUrl}/comment`, { method: 'POST', headers: ana })).status, 429);

        //Bob still has his own bucket even though both requests came from one address.
        assert.strictEqual((await fetch(`${baseUrl}/comment`, { method: 'POST', headers: bob })).status, 200);
    } finally {
        server.close();
    }
});

test('an anonymous request falls back to the IP bucket', async () => {
    const clock = { now: Date.now() };
    const limiters = createLimiters({
        storeFor: (name, windowMs) => fakeStore(windowMs, clock),
        overrides: { password: { windowMs: HOUR, limit: 1 } }
    });
    const { server, baseUrl } = await startApp(limiters, (app) => {
        app.post('/password', limiters.password, (req, res) => res.send({ ok: true }));
    });

    try {
        assert.strictEqual((await fetch(`${baseUrl}/password`, { method: 'POST' })).status, 200);
        assert.strictEqual((await fetch(`${baseUrl}/password`, { method: 'POST' })).status, 429);
    } finally {
        server.close();
    }
});

test('the 429 body keeps the error envelope and carries Retry-After', async () => {
    const clock = { now: Date.now() };
    const limiters = createLimiters({
        storeFor: (name, windowMs) => fakeStore(windowMs, clock),
        overrides: { signup: { windowMs: HOUR, limit: 1 } }
    });
    const { server, baseUrl } = await startApp(limiters, (app) => {
        app.post('/signup', limiters.signup, (req, res) => res.send({ ok: true }));
    });

    try {
        await fetch(`${baseUrl}/signup`, { method: 'POST' });
        const blocked = await fetch(`${baseUrl}/signup`, { method: 'POST' });
        assert.strictEqual(blocked.status, 429);
        assert.deepStrictEqual(await blocked.json(), {
            isSuccess: false,
            detail: 'Too many requests, try again later'
        });
        const retryAfter = Number(blocked.headers.get('retry-after'));
        assert.ok(Number.isInteger(retryAfter) && retryAfter > 0);
        assert.ok(retryAfter <= HOUR / 1000);
    } finally {
        server.close();
    }
});

test('the global limiter skips health, public files and the built clients', async () => {
    const clock = { now: Date.now() };
    const limiters = createLimiters({
        storeFor: (name, windowMs) => fakeStore(windowMs, clock),
        overrides: { global: { windowMs: 60_000, limit: 1 } }
    });
    const { server, baseUrl } = await startApp(limiters, (app) => {
        app.get('/api/health', (req, res) => res.send({ ok: true }));
        app.get('/public/file.txt', (req, res) => res.type('text/plain').send('public'));
        app.get('/', (req, res) => res.type('html').send('<div>vue</div>'));
        app.get('/flutter/', (req, res) => res.type('html').send('<div>flutter</div>'));
        app.get('/api/dish/selection', (req, res) => res.send({ ok: true }));
    });

    try {
        for (const path of ['/api/health', '/api/health', '/public/file.txt', '/public/file.txt', '/', '/flutter/']) {
            assert.strictEqual((await fetch(baseUrl + path)).status, 200, path);
        }
        //Express matches routes case-insensitively, so the skip list must too.
        for (const path of ['/API/HEALTH', '/Api/Health', '/PUBLIC/file.txt']) {
            assert.strictEqual((await fetch(baseUrl + path)).status, 200, path);
        }

        assert.strictEqual((await fetch(`${baseUrl}/api/dish/selection`)).status, 200);
        assert.strictEqual((await fetch(`${baseUrl}/API/DISH/SELECTION`)).status, 429);
    } finally {
        server.close();
    }
});
