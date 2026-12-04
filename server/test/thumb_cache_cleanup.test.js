const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { selectExpired, resolveCacheTarget } = require('../config/image/cache_cleanup');

function stats(_kind, _mtimeMs) {
    return {
        mtimeMs: _mtimeMs,
        isFile: () => _kind === 'file',
        isDirectory: () => _kind === 'directory',
        isSymbolicLink: () => _kind === 'symlink'
    };
}

test('selectExpired keeps only old cache files and never a directory or symlink', () => {
    const entries = [
        { name: 'old.webp', stats: stats('file', 1000) },
        { name: 'old.jpg', stats: stats('file', 1200) },
        { name: 'old.png', stats: stats('file', 1000) },
        { name: 'old.webp.tmp', stats: stats('file', 1000) },
        { name: 'new.webp', stats: stats('file', 2000) },
        { name: 'old.webp', stats: stats('directory', 1000) },
        { name: 'linked.webp', stats: stats('symlink', 1000) },
        { name: 'exact.webp', stats: stats('file', 1500) }
    ];
    assert.deepStrictEqual(
        selectExpired(entries, 1500).map(entry => entry.name),
        ['old.webp', 'old.jpg']
    );
});

test('selectExpired compares extensions case-insensitively and rejects a bad cutoff', () => {
    const entries = [
        { name: 'UPPER.WEBP', stats: stats('file', 1000) },
        { name: 'photo.JPG', stats: stats('file', 1000) }
    ];
    assert.strictEqual(selectExpired(entries, 1500).length, 2);
    assert.deepStrictEqual(selectExpired(entries, Number.NaN), []);
});

test('resolveCacheTarget stays inside server/public/.thumbs', () => {
    const serverRoot = path.resolve(__dirname, '..');
    const root = path.join(serverRoot, 'public', '.thumbs');
    assert.strictEqual(resolveCacheTarget(serverRoot), root);
    //Absolute input, as produced by path.resolve on either platform.
    assert.strictEqual(resolveCacheTarget(serverRoot, path.resolve(root)), root);
    assert.strictEqual(resolveCacheTarget(serverRoot, path.resolve(root, 'sub')), path.join(root, 'sub'));
    //Relative input is server-relative, not cwd-relative.
    assert.strictEqual(resolveCacheTarget(serverRoot, path.join('public', '.thumbs')), root);
    assert.strictEqual(
        resolveCacheTarget(serverRoot, path.join('public', '.thumbs', 'sub')),
        path.join(root, 'sub')
    );
    assert.strictEqual(resolveCacheTarget(serverRoot, path.join(serverRoot, 'public')), null);
    assert.strictEqual(resolveCacheTarget(serverRoot, path.join(serverRoot, 'public', '.thumbs2')), null);
    assert.strictEqual(resolveCacheTarget(serverRoot, path.join(root, '..', 'pictures')), null);
    assert.strictEqual(resolveCacheTarget(serverRoot, 'public'), null);
    assert.strictEqual(resolveCacheTarget(serverRoot, '..'), null);
});
