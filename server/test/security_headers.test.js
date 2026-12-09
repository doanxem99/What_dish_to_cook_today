const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { once } = require('node:events');

const createSecurityHeaders = require('../config/security/headers');
const createCompression = require('../config/security/compression');

const BIG_JSON = { items: Array.from({ length: 80 }, (_, index) => ({ id: index, name: `Dish ${index}` })) };

async function startApp(env) {
    const app = express();
    app.disable('x-powered-by');
    app.use(createSecurityHeaders(env));
    app.use(createCompression());
    app.get('/', (req, res) => res.type('html').send('<div id="app">vue</div>'));
    app.get('/api/health', (req, res) => res.send({ status: 'ok' }));
    app.get('/api/dish/selection', (req, res) => res.send(BIG_JSON));
    app.get('/api/small', (req, res) => res.send({ ok: true }));
    app.get('/image.jpg', (req, res) => res.type('image/jpeg').send(Buffer.alloc(2048, 1)));
    app.get('/api/image/thumb', (req, res) => res.type('image/webp').send(Buffer.alloc(2048, 1)));
    app.get('/public/file.jpg', (req, res) => res.type('image/jpeg').send(Buffer.alloc(2048, 1)));
    app.get('/api/ai/chat', (req, res) => {
        res.type('text/event-stream');
        res.write('data: one\n\n');
        res.end('data: ' + 'x'.repeat(2048) + '\n\n');
    });

    const server = app.listen(0);
    await once(server, 'listening');
    return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

test('baseline headers are set on the client and on API routes', async () => {
    const { server, baseUrl } = await startApp({});

    try {
        for (const path of ['/', '/api/health']) {
            const response = await fetch(baseUrl + path);
            assert.strictEqual(response.headers.get('x-content-type-options'), 'nosniff', path);
            assert.strictEqual(response.headers.get('x-frame-options'), 'DENY', path);
            assert.strictEqual(response.headers.get('referrer-policy'), 'no-referrer', path);
            assert.strictEqual(response.headers.get('x-powered-by'), null, path);
        }
    } finally {
        server.close();
    }
});

test('CSP and COEP stay off for the inline client bootstrap', async () => {
    const { server, baseUrl } = await startApp({});

    try {
        const response = await fetch(`${baseUrl}/`);
        assert.strictEqual(response.headers.get('content-security-policy'), null);
        assert.strictEqual(response.headers.get('cross-origin-embedder-policy'), null);
    } finally {
        server.close();
    }
});

test('HSTS is absent unless the app runs behind a proxy', async () => {
    const direct = await startApp({});
    try {
        const response = await fetch(`${direct.baseUrl}/api/health`);
        assert.strictEqual(response.headers.get('strict-transport-security'), null);
    } finally {
        direct.server.close();
    }

    const proxied = await startApp({ TRUST_PROXY: '1' });
    try {
        const response = await fetch(`${proxied.baseUrl}/api/health`);
        assert.match(response.headers.get('strict-transport-security'), /max-age=\d+/);
    } finally {
        proxied.server.close();
    }
});

test('large JSON is gzipped and large images are not', async () => {
    const { server, baseUrl } = await startApp({});

    try {
        const json = await fetch(`${baseUrl}/api/dish/selection`, {
            headers: { 'accept-encoding': 'gzip' }
        });
        assert.strictEqual(json.status, 200);
        assert.strictEqual(json.headers.get('content-encoding'), 'gzip');
        assert.deepStrictEqual(await json.json(), BIG_JSON);

        for (const path of ['/image.jpg', '/api/image/thumb']) {
            const image = await fetch(baseUrl + path, { headers: { 'accept-encoding': 'gzip' } });
            assert.strictEqual(image.status, 200, path);
            assert.strictEqual(image.headers.get('content-encoding'), null, path);
        }

        const small = await fetch(`${baseUrl}/api/small`, { headers: { 'accept-encoding': 'gzip' } });
        assert.strictEqual(small.headers.get('content-encoding'), null);

        //An SSE stream must not be gzipped, or tokens arrive in one burst at the end.
        const events = await fetch(`${baseUrl}/api/ai/chat`, { headers: { 'accept-encoding': 'gzip' } });
        assert.strictEqual(events.headers.get('content-type'), 'text/event-stream; charset=utf-8');
        assert.strictEqual(events.headers.get('content-encoding'), null);
    } finally {
        server.close();
    }
});

test('stored images may be read cross-origin, other API responses may not', async () => {
    const { server, baseUrl } = await startApp({});

    try {
        for (const path of ['/public/file.jpg', '/PUBLIC/file.jpg', '/api/image/thumb']) {
            const image = await fetch(baseUrl + path);
            assert.strictEqual(image.status, 200, path);
            assert.strictEqual(image.headers.get('cross-origin-resource-policy'), 'cross-origin', path);
        }

        const api = await fetch(`${baseUrl}/api/dish/selection`);
        assert.strictEqual(api.headers.get('cross-origin-resource-policy'), 'same-origin');
    } finally {
        server.close();
    }
});
