const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { once } = require('node:events');
const express = require('express');
const {
    buildPayload,
    sendAlert,
    statusAlertMiddleware,
    resetThrottle,
    throttleDropped,
    THROTTLE_MS
} = require('../config/admin/alerts');

test.beforeEach(() => {
    resetThrottle();
});

test('buildPayload keeps the documented shape and truncates detail to 200 chars', () => {
    const payload = buildPayload('job_failed', 'x'.repeat(500), Date.UTC(2026, 0, 2, 3, 4, 5));

    assert.deepStrictEqual(Object.keys(payload).sort(), ['app', 'at', 'detail', 'event']);
    assert.strictEqual(payload.app, 'what-dish');
    assert.strictEqual(payload.event, 'job_failed');
    assert.strictEqual(payload.detail.length, 200);
    assert.strictEqual(payload.at, '2026-01-02T03:04:05.000Z');
});

test('buildPayload drops stack traces and redacts secrets', () => {
    const payload = buildPayload(
        'http_5xx',
        'POST /api/x failed\n    at handler (/app/routes/x.js:1:1)\ntoken=abc123 cookie=def'
    );

    assert.strictEqual(payload.detail, 'POST /api/x failed');
    assert.strictEqual(buildPayload('http_5xx', 'boom token=abc123').detail, 'boom token [redacted]');
    assert.strictEqual(buildPayload('http_5xx', 'Authorization: Bearer abc').detail, 'Authorization [redacted]');
});

test('sendAlert posts exactly one payload to the webhook', async () => {
    const received = [];
    const stub = http.createServer((req, res) => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            received.push(JSON.parse(body));
            res.writeHead(200).end('ok');
        });
    });
    stub.listen(0);
    await once(stub, 'listening');

    const saved = process.env.ALERT_WEBHOOK_URL;
    process.env.ALERT_WEBHOOK_URL = `http://127.0.0.1:${stub.address().port}/hook`;
    try {
        await sendAlert('job_failed', 'backup failed');
        assert.strictEqual(received.length, 1);
        assert.strictEqual(received[0].app, 'what-dish');
        assert.strictEqual(received[0].event, 'job_failed');
        assert.strictEqual(received[0].detail, 'backup failed');
        assert.ok(!Number.isNaN(Date.parse(received[0].at)));
    } finally {
        if (saved === undefined) { delete process.env.ALERT_WEBHOOK_URL; } else { process.env.ALERT_WEBHOOK_URL = saved; }
        stub.close();
    }
});

test('the status middleware alerts once on a 5xx and not on a 4xx or 503', async () => {
    const received = [];
    const stub = http.createServer((req, res) => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            received.push(JSON.parse(body));
            res.writeHead(200).end('ok');
        });
    });
    stub.listen(0);
    await once(stub, 'listening');

    const saved = process.env.ALERT_WEBHOOK_URL;
    process.env.ALERT_WEBHOOK_URL = `http://127.0.0.1:${stub.address().port}/hook`;
    const app = express();
    app.use(statusAlertMiddleware);
    app.get('/boom', (req, res) => res.status(500).send('boom'));
    app.get('/bad', (req, res) => res.status(400).send('bad'));
    app.get('/down', (req, res) => res.status(503).send('maintenance'));
    const server = app.listen(0);
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        await fetch(`${base}/boom`);
        await fetch(`${base}/bad`);
        await fetch(`${base}/down`);
        await new Promise(resolve => setTimeout(resolve, 300));
        assert.strictEqual(received.length, 1);
        assert.strictEqual(received[0].event, 'http_5xx');
        assert.match(received[0].detail, /^GET \/boom 500/);
    } finally {
        if (saved === undefined) { delete process.env.ALERT_WEBHOOK_URL; } else { process.env.ALERT_WEBHOOK_URL = saved; }
        server.close();
        stub.close();
    }
});

test('sendAlert throttles one event+route per 60 s and counts the drops', async () => {
    const received = [];
    const stub = http.createServer((req, res) => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            received.push(JSON.parse(body));
            res.writeHead(200).end('ok');
        });
    });
    stub.listen(0);
    await once(stub, 'listening');

    const saved = process.env.ALERT_WEBHOOK_URL;
    process.env.ALERT_WEBHOOK_URL = `http://127.0.0.1:${stub.address().port}/hook`;
    try {
        const first = await sendAlert('http_5xx', 'first', { route: '/api/x', now: 1000 });
        assert.strictEqual(first.detail, 'first');

        const dropped = await sendAlert('http_5xx', 'storm', { route: '/api/x', now: 1000 + THROTTLE_MS - 1 });
        assert.strictEqual(dropped, null);
        assert.strictEqual(received.length, 1);
        assert.strictEqual(throttleDropped().get('http_5xx:/api/x'), 1);

        //A different route keeps its own budget.
        await sendAlert('http_5xx', 'other', { route: '/api/y', now: 1000 });
        assert.strictEqual(received.length, 2);

        //The first key opens again once the window has passed.
        await sendAlert('http_5xx', 'after', { route: '/api/x', now: 1000 + THROTTLE_MS });
        assert.strictEqual(received.length, 3);
    } finally {
        if (saved === undefined) { delete process.env.ALERT_WEBHOOK_URL; } else { process.env.ALERT_WEBHOOK_URL = saved; }
        stub.close();
    }
});

test('sendAlert is silent without a URL and ignores a dead webhook', async () => {
    const saved = process.env.ALERT_WEBHOOK_URL;
    try {
        delete process.env.ALERT_WEBHOOK_URL;
        assert.strictEqual(await sendAlert('job_failed', 'x'), null);

        process.env.ALERT_WEBHOOK_URL = 'http://127.0.0.1:1/hook';
        assert.strictEqual(await sendAlert('job_failed', 'x'), null);
    } finally {
        if (saved === undefined) { delete process.env.ALERT_WEBHOOK_URL; } else { process.env.ALERT_WEBHOOK_URL = saved; }
    }
});
