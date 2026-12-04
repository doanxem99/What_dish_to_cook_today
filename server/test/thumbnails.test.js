const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs-extra');
const os = require('os');
const path = require('path');
const zlib = require('node:zlib');
const { once } = require('node:events');
const express = require('express');

//Count real sharp() calls so a cache hit and a shared in-flight render are visible.
const sharpOriginal = require('sharp');
const sharpModulePath = require.resolve('sharp');
const sharpCacheEntry = require.cache[sharpModulePath];
let sharpCalls = 0;
let renderGate = null;
const sharpSpy = function(...args) {
    sharpCalls++;
    const instance = sharpOriginal(...args);
    if (renderGate) {
        //Hold every encode so semaphore tests can observe the queue deterministically.
        const toFile = instance.toFile.bind(instance);
        instance.toFile = async function(...fileArgs) {
            await renderGate;
            return toFile(...fileArgs);
        };
    }
    return instance;
};
Object.assign(sharpSpy, sharpOriginal);
sharpCacheEntry.exports = sharpSpy;
const createImageRouter = require('../routes/api/image');
const thumbnails = require('../config/image/thumbnails');
sharpCacheEntry.exports = sharpOriginal;

const WIDTHS = [160, 320, 480, 640, 960];

let serverRoot;
let server;
let baseUrl;

async function startServer() {
    serverRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'wdct-thumbs-'));
    await fs.outputFile(
        path.join(serverRoot, 'public', 'pictures', 'dish.jpg'),
        await sharpOriginal({
            create: { width: 900, height: 600, channels: 3, background: { r: 180, g: 90, b: 40 } }
        }).jpeg({ quality: 90 }).toBuffer()
    );
    await fs.outputFile(
        path.join(serverRoot, 'public', 'gallery', 'small.png'),
        await sharpOriginal({
            create: { width: 100, height: 80, channels: 3, background: { r: 20, g: 120, b: 200 } }
        }).png().toBuffer()
    );
    await fs.outputFile(path.join(serverRoot, 'public', 'gallery', 'notes.txt'), 'not an image');
    await fs.copy(
        path.join(serverRoot, 'public', 'pictures', 'dish.jpg'),
        path.join(serverRoot, 'public', 'pictures', 'concurrent.jpg')
    );
    await fs.copy(
        path.join(serverRoot, 'public', 'pictures', 'dish.jpg'),
        path.join(serverRoot, 'public', 'pictures', 'spellings.jpg')
    );
    for (let index = 0; index < 10; index++) {
        await fs.copy(
            path.join(serverRoot, 'public', 'gallery', 'small.png'),
            path.join(serverRoot, 'public', 'gallery', `busy${index}.jpg`)
        );
    }

    const app = express();
    app.use('/api/image', createImageRouter({ serverRoot }));
    server = app.listen(0);
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function thumb(query, accept) {
    const headers = accept ? { accept } : {};
    return fetch(`${baseUrl}/api/image/thumb?${query}`, { headers });
}

function cacheFiles() {
    const dir = path.join(serverRoot, 'public', '.thumbs');
    return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
}

async function waitFor(check, timeoutMs = 2000) {
    const start = Date.now();
    while (!check()) {
        if (Date.now() - start > timeoutMs) {
            throw new Error('Timed out waiting for the expected state');
        }
        await new Promise(resolve => setTimeout(resolve, 5));
    }
}

test.before(startServer);

test.after(async () => {
    server.close();
    await fs.remove(serverRoot);
});

test('thumbnailPath is a stable hash with the format extension', () => {
    const webp = thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 320, 'webp');
    const jpeg = thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 320, 'jpeg');
    assert.match(path.basename(webp), /^[a-f0-9]{64}\.webp$/);
    assert.match(path.basename(jpeg), /^[a-f0-9]{64}\.jpg$/);
    assert.strictEqual(webp, thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 320, 'webp'));
    assert.notStrictEqual(webp, thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 480, 'webp'));
});

test('thumbnailPath ignores trailing slashes and moves with the source version', () => {
    const plain = thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 320, 'webp');
    assert.strictEqual(plain, thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg/', 320, 'webp'));
    assert.strictEqual(plain, thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg///', 320, 'webp'));
    assert.notStrictEqual(plain, thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 320, 'webp', 1700000000000));
    assert.notStrictEqual(
        thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 320, 'webp', 1700000000000),
        thumbnails.thumbnailPath(serverRoot, 'public/pictures/dish.jpg', 320, 'webp', 1700000000001)
    );
});

test('every allowed width returns a WebP at that width with a revalidating cache header', async () => {
    for (const width of WIDTHS) {
        const response = await thumb(`path=public/pictures/dish.jpg&w=${width}`, 'image/webp');
        assert.strictEqual(response.status, 200, `width ${width}`);
        assert.strictEqual(response.headers.get('content-type'), 'image/webp');
        assert.strictEqual(response.headers.get('cache-control'), 'public, max-age=86400, stale-while-revalidate=604800');
        assert.strictEqual(response.headers.get('vary'), 'Origin, Accept');
        const body = Buffer.from(await response.arrayBuffer());
        const metadata = await sharpOriginal(body).metadata();
        assert.strictEqual(metadata.format, 'webp');
        assert.strictEqual(metadata.width, Math.min(width, 900));
    }
});

test('a second request with the returned ETag answers 304 with no body', async () => {
    const url = 'path=public/pictures/dish.jpg&w=480';
    const first = await thumb(url, 'image/webp');
    assert.strictEqual(first.status, 200);
    const etag = first.headers.get('etag');
    assert.match(etag, /^"[^"]+"$/);

    const second = await fetch(`${baseUrl}/api/image/thumb?${url}`, {
        headers: { accept: 'image/webp', 'if-none-match': etag }
    });
    assert.strictEqual(second.status, 304);
    assert.strictEqual(second.headers.get('etag'), etag);
    assert.strictEqual(second.headers.get('cache-control'), 'public, max-age=86400, stale-while-revalidate=604800');
    assert.strictEqual(second.headers.get('vary'), 'Origin, Accept');
    assert.strictEqual((await second.arrayBuffer()).byteLength, 0);
});

test('a stale ETag answers 200, and a weak or listed match still answers 304', async () => {
    const url = 'path=public/pictures/dish.jpg&w=640';
    const first = await thumb(url, 'image/webp');
    const etag = first.headers.get('etag');

    const stale = await fetch(`${baseUrl}/api/image/thumb?${url}`, {
        headers: { accept: 'image/webp', 'if-none-match': '"0-640-webp-0"' }
    });
    assert.strictEqual(stale.status, 200);
    assert.ok((await stale.arrayBuffer()).byteLength > 0);

    for (const header of ['W/' + etag, `"other", ${etag}`, `W/"other", W/${etag}`]) {
        const response = await fetch(`${baseUrl}/api/image/thumb?${url}`, {
            headers: { accept: 'image/webp', 'if-none-match': header }
        });
        assert.strictEqual(response.status, 304, header);
        assert.strictEqual((await response.arrayBuffer()).byteLength, 0);
    }
});

test('a missing width defaults to 480', async () => {
    const response = await thumb('path=public/pictures/dish.jpg', 'image/webp');
    assert.strictEqual(response.status, 200);
    const metadata = await sharpOriginal(Buffer.from(await response.arrayBuffer())).metadata();
    assert.strictEqual(metadata.width, 480);
});

test('a JPEG client gets a JPEG thumbnail', async () => {
    const response = await thumb('path=public/pictures/dish.jpg&w=320', 'image/jpeg');
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.headers.get('content-type'), 'image/jpeg');
    const metadata = await sharpOriginal(Buffer.from(await response.arrayBuffer())).metadata();
    assert.strictEqual(metadata.format, 'jpeg');
    assert.strictEqual(metadata.width, 320);
});

test('image/webp;q=0 is a client that does not accept WebP', async () => {
    const response = await thumb('path=public/pictures/dish.jpg&w=320', 'image/webp;q=0');
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.headers.get('content-type'), 'image/jpeg');
});

test('a width outside the allowed list is a 400', async () => {
    for (const width of ['100', '321', 'abc', '', '-480', '480.5']) {
        const response = await thumb(`path=public/pictures/dish.jpg&w=${encodeURIComponent(width)}`);
        assert.strictEqual(response.status, 400, `width ${JSON.stringify(width)}`);
        const body = await response.json();
        assert.strictEqual(body.isSuccess, false);
        assert.strictEqual(typeof body.detail, 'string');
    }
});

test('traversal and non-public paths are a 400', async () => {
    const attempts = [
        '../../etc/passwd',
        'public/../../server/app.js',
        'public/..\\..\\server\\app.js',
        '..\\..\\server\\app.js',
        'pictures/dish.jpg',
        '/public/pictures/dish.jpg',
        'public/pictures/../../../server/package.json'
    ];
    for (const attempt of attempts) {
        const response = await thumb(`path=${encodeURIComponent(attempt)}&w=320`);
        assert.strictEqual(response.status, 400, attempt);
        const body = await response.json();
        assert.strictEqual(body.isSuccess, false);
    }
});

test('a missing source is a 404 and creates no cache file', async () => {
    const before = cacheFiles().length;
    const response = await thumb('path=public/pictures/missing.jpg&w=320');
    assert.strictEqual(response.status, 404);
    const body = await response.json();
    assert.strictEqual(body.isSuccess, false);
    assert.strictEqual(cacheFiles().length, before);
});

test('a non-image source is a 422 and creates no cache file', async () => {
    const before = cacheFiles().length;
    const response = await thumb('path=public/gallery/notes.txt&w=320');
    assert.strictEqual(response.status, 422);
    const body = await response.json();
    assert.strictEqual(body.isSuccess, false);
    assert.strictEqual(typeof body.detail, 'string');
    assert.strictEqual(cacheFiles().length, before);
});

test('a source smaller than the width is never enlarged', async () => {
    const response = await thumb('path=public/gallery/small.png&w=960', 'image/webp');
    assert.strictEqual(response.status, 200);
    const metadata = await sharpOriginal(Buffer.from(await response.arrayBuffer())).metadata();
    assert.strictEqual(metadata.width, 100);
});

//A tiny 8-bit greyscale PNG of any size: zeros compress to a few KB, so the test does not allocate a huge raster.
function solidPng(_width, _height) {
    const chunk = (_type, _data) => {
        const head = Buffer.alloc(8);
        head.writeUInt32BE(_data.length, 0);
        head.write(_type, 4, 'ascii');
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), _data])) >>> 0, 0);
        return Buffer.concat([head, _data, crc]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(_width, 0);
    header.writeUInt32BE(_height, 4);
    header[8] = 8;
    header[9] = 0;
    const raw = Buffer.alloc((_width + 1) * _height);
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', header),
        chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

test('an image above the decode pixel limit is a 422 and creates no cache file', async () => {
    const storedPath = 'public/gallery/huge.png';
    //6500x6500 is 42.25 MP, above the 40 MP limit.
    await fs.outputFile(path.join(serverRoot, 'public', 'gallery', 'huge.png'), solidPng(6500, 6500));
    const before = cacheFiles().length;
    const response = await thumb(`path=${encodeURIComponent(storedPath)}&w=320`, 'image/webp');
    assert.strictEqual(response.status, 422);
    const body = await response.json();
    assert.strictEqual(body.isSuccess, false);
    assert.match(body.detail, /too large/i);
    assert.strictEqual(cacheFiles().length, before);
});

test('replacing a source changes its cache key and serves the new bytes', async () => {
    const storedPath = 'public/gallery/version.png';
    const sourcePath = path.join(serverRoot, 'public', 'gallery', 'version.png');
    await fs.copy(path.join(serverRoot, 'public', 'gallery', 'small.png'), sourcePath);
    const filesBefore = cacheFiles().length;

    const first = await thumb(`path=${encodeURIComponent(storedPath)}&w=320`, 'image/webp');
    assert.strictEqual(first.status, 200);
    const firstEtag = first.headers.get('etag');
    const firstBytes = Buffer.from(await first.arrayBuffer());

    await fs.outputFile(sourcePath, await sharpOriginal({
        create: { width: 400, height: 300, channels: 3, background: { r: 240, g: 10, b: 10 } }
    }).png().toBuffer());
    //A future mtime makes the version change explicit even on a coarse filesystem clock.
    await fs.utimes(sourcePath, new Date(), new Date(Date.now() + 5000));

    const second = await thumb(`path=${encodeURIComponent(storedPath)}&w=320`, 'image/webp');
    assert.strictEqual(second.status, 200);
    const secondBytes = Buffer.from(await second.arrayBuffer());
    assert.notDeepStrictEqual(secondBytes, firstBytes);
    assert.notStrictEqual(second.headers.get('etag'), firstEtag);
    assert.strictEqual(cacheFiles().length - filesBefore, 2);
});

test('deleting a source makes its cached thumb a 404', async () => {
    const storedPath = 'public/gallery/vanishing.png';
    const sourcePath = path.join(serverRoot, 'public', 'gallery', 'vanishing.png');
    await fs.copy(path.join(serverRoot, 'public', 'gallery', 'small.png'), sourcePath);
    const first = await thumb(`path=${encodeURIComponent(storedPath)}&w=160`, 'image/webp');
    assert.strictEqual(first.status, 200);
    const filesBefore = cacheFiles().length;

    await fs.remove(sourcePath);
    const response = await thumb(`path=${encodeURIComponent(storedPath)}&w=160`, 'image/webp');
    assert.strictEqual(response.status, 404);
    const body = await response.json();
    assert.strictEqual(body.isSuccess, false);
    assert.strictEqual(cacheFiles().length, filesBefore);
});

test('the second request for one URL is served from disk without resizing', async () => {
    const url = 'path=public/pictures/dish.jpg&w=640';
    await thumb(url, 'image/jpeg');
    const before = sharpCalls;
    const response = await thumb(url, 'image/jpeg');
    assert.strictEqual(response.status, 200);
    assert.strictEqual(sharpCalls, before);
});

test('concurrent requests for one missing cache entry share a single render', async () => {
    const storedPath = 'public/pictures/concurrent.jpg';
    const before = sharpCalls;
    const results = await Promise.all([
        thumbnails.renderThumbnail(serverRoot, storedPath, 160, 'webp'),
        thumbnails.renderThumbnail(serverRoot, storedPath, 160, 'webp'),
        thumbnails.renderThumbnail(serverRoot, storedPath, 160, 'webp')
    ]);
    assert.strictEqual(sharpCalls - before, 1);
    assert.strictEqual(new Set(results.map(result => result.path)).size, 1);
    assert.ok(fs.existsSync(results[0].path));
});

test('renderThumbnail rejects a path outside public with a bad_path error', async () => {
    await assert.rejects(
        thumbnails.renderThumbnail(serverRoot, 'public/../../server/app.js', 320, 'webp'),
        (error) => error.code === 'bad_path'
    );
});

test('equivalent spellings of one path share one cache file and one render', async () => {
    const spellings = [
        'public/pictures/spellings.jpg',
        'public/pictures/../pictures/spellings.jpg',
        'public/./pictures/spellings.jpg',
        'public/pictures/./spellings.jpg'
    ];
    const filesBefore = cacheFiles().length;
    const callsBefore = sharpCalls;
    for (const storedPath of spellings) {
        const response = await thumb(`path=${encodeURIComponent(storedPath)}&w=320`, 'image/jpeg');
        assert.strictEqual(response.status, 200, storedPath);
    }
    assert.strictEqual(sharpCalls - callsBefore, 1);
    assert.strictEqual(cacheFiles().length - filesBefore, 1);
});

test('a third concurrent render queues behind the two active slots', async () => {
    let release;
    renderGate = new Promise((resolve) => { release = resolve; });
    const before = sharpCalls;
    const jobs = [0, 1, 2].map((index) =>
        thumbnails.renderThumbnail(serverRoot, `public/gallery/busy${index}.jpg`, 320, 'webp'));
    await waitFor(() => sharpCalls - before >= 2);
    assert.strictEqual(sharpCalls - before, 2);
    release();
    const results = await Promise.all(jobs);
    assert.strictEqual(results.length, 3);
    assert.strictEqual(sharpCalls - before, 3);
    renderGate = null;
});

test('a render beyond the queue answers 503 and is not started', async () => {
    let release;
    renderGate = new Promise((resolve) => { release = resolve; });
    const before = sharpCalls;
    const held = [];
    for (let index = 0; index < 10; index++) {
        held.push(thumbnails.renderThumbnail(serverRoot, `public/gallery/busy${index}.jpg`, 160, 'webp'));
    }
    await waitFor(() => sharpCalls - before >= 2);
    //Let the remaining calls reach the queue before the extra request arrives.
    await new Promise((resolve) => setTimeout(resolve, 100));

    const response = await thumb('path=public/gallery/small.png&w=160', 'image/webp');
    assert.strictEqual(response.status, 503);
    const body = await response.json();
    assert.strictEqual(body.isSuccess, false);
    assert.strictEqual(typeof body.detail, 'string');
    assert.strictEqual(sharpCalls - before, 2);

    release();
    const settled = await Promise.allSettled(held);
    assert.deepStrictEqual(settled.map(result => result.status), new Array(10).fill('fulfilled'));
    renderGate = null;
});
