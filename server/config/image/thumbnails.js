const fs = require('fs-extra');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const { resolveInside } = require('../file/file_action');

const WIDTHS = [160, 320, 480, 640, 960];
const DEFAULT_WIDTH = 480;
const PUBLIC_PREFIX = 'public/';
const CACHE_FOLDER = '.thumbs';
const WEBP_QUALITY = 78;
const JPEG_QUALITY = 80;
const FORMAT_EXTENSION = { webp: '.webp', jpeg: '.jpg' };
const MAX_CONCURRENT_RENDERS = 2;
const MAX_QUEUED_RENDERS = 8;
//A 5 MB upload can decode to a gigapixel raster; refuse anything above 40 MP before the decode allocates.
const MAX_INPUT_PIXELS = 40e6;

//Sharp must not fan out per image while two renders already share the process.
sharp.concurrency(1);

//One in-flight render per cache file, so two requests for the same thumb do the work once.
const inFlight = new Map();
//Cache hits are logged once per file, not once per request.
const reportedHits = new Set();

let activeRenders = 0;
const renderQueue = [];

const acquireRenderSlot = function() {
    if (activeRenders < MAX_CONCURRENT_RENDERS) {
        activeRenders++;
        return Promise.resolve();
    }
    if (renderQueue.length >= MAX_QUEUED_RENDERS) {
        return Promise.reject(thumbnailError('busy', 'Thumbnail service is busy'));
    }
    return new Promise((resolve) => renderQueue.push(resolve));
};

const releaseRenderSlot = function() {
    const next = renderQueue.shift();
    if (next) {
        //Hand the slot straight to the next waiter; the active count does not change.
        next();
        return;
    }
    activeRenders--;
};

const thumbnailError = function(_code, _message) {
    const error = new Error(_message);
    error.code = _code;
    return error;
};

//Stored paths come from the database as "public/..."; anything else is refused before it reaches the disk.
const normaliseStoredPath = function(_storedPath) {
    if (typeof _storedPath !== 'string' || _storedPath.length === 0 || _storedPath.includes('\0')) {
        return null;
    }
    const normalised = _storedPath.replace(/\\/g, '/');
    if (!normalised.startsWith(PUBLIC_PREFIX)) {
        return null;
    }
    return normalised;
};

const parseWidth = function(_value) {
    if (_value === undefined) {
        return DEFAULT_WIDTH;
    }
    const width = Number(_value);
    return WIDTHS.includes(width) ? width : null;
};

const thumbnailPath = function(_serverRoot, _storedPath, _width, _format, _version) {
    const extension = FORMAT_EXTENSION[_format];
    if (!extension) {
        throw thumbnailError('bad_format', 'Unknown thumbnail format ' + _format);
    }
    const normalised = normaliseStoredPath(_storedPath);
    //Hash the resolved spelling so public/p/a.jpg, public/./p/a.jpg and public/p/../p/a.jpg share one file.
    const keyPath = normalised ? path.posix.normalize(normalised) : _storedPath;
    //Trailing slashes are not part of the identity; a path and the same path with "/" must not split the cache.
    const identity = keyPath.replace(/\/+$/, '');
    const key = crypto.createHash('sha256')
        .update(identity + '|' + _width + '|' + _format + '|' + (_version === undefined ? '' : _version))
        .digest('hex');
    return path.join(_serverRoot, 'public', CACHE_FOLDER, key + extension);
};

//Absolute source path inside server/public, or null when the stored path is bad or leaves public.
const resolveSource = function(_serverRoot, _storedPath) {
    const normalised = normaliseStoredPath(_storedPath);
    if (!normalised) {
        return null;
    }
    return resolveInside(path.join(_serverRoot, 'public'), normalised.slice(PUBLIC_PREFIX.length));
};

const encodeThumbnail = function(_source, _width, _format) {
    const pipeline = sharp(_source, { limitInputPixels: MAX_INPUT_PIXELS })
        .rotate()
        .resize({ width: _width, withoutEnlargement: true });
    return _format === 'webp'
        ? pipeline.webp({ quality: WEBP_QUALITY })
        : pipeline.jpeg({ quality: JPEG_QUALITY });
};

//The cache is keyed by the source mtime, so a replaced source lands on a new file and the old one
//stays behind until the folder is cleared. A deleted source is a 404 before the cache is read.
const renderOnce = async function(_source, _cachePath, _width, _format) {
    if (await fs.pathExists(_cachePath)) {
        if (!reportedHits.has(_cachePath)) {
            reportedHits.add(_cachePath);
            console.log('Thumbnail cache hit: ' + path.basename(_cachePath));
        }
        return { path: _cachePath, cached: true };
    }

    await fs.ensureDir(path.dirname(_cachePath));
    await acquireRenderSlot();
    //A reader must never see a half-written thumb, so write beside the target and rename.
    const tempPath = _cachePath + '.' + process.pid + '.' + crypto.randomBytes(6).toString('hex') + '.tmp';
    try {
        await encodeThumbnail(_source, _width, _format).toFile(tempPath);
        await fs.rename(tempPath, _cachePath);
    } catch (error) {
        await fs.remove(tempPath).catch(() => {});
        //The source can vanish between the stat and the decode.
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
            throw thumbnailError('missing_source', 'Source image not found');
        }
        if (/pixel limit/i.test(error.message || '')) {
            throw thumbnailError('too_large', 'Source image is too large to decode safely (over 40 megapixels)');
        }
        if (typeof error.code === 'string' && /^E[A-Z]+$/.test(error.code)) {
            throw error;
        }
        throw thumbnailError('not_image', 'Source is not a decodable image');
    } finally {
        releaseRenderSlot();
    }
    return { path: _cachePath, cached: false };
};

//The cache key already tracks the source mtime, so a cheap validator is enough for revalidation.
const buildEtag = function(_mtimeMs, _width, _format, _size) {
    return '"' + _mtimeMs + '-' + _width + '-' + _format + '-' + _size + '"';
};

const withCacheStat = function(_result, _mtimeMs, _width, _format) {
    return fs.stat(_result.path).then((cacheStat) => ({
        path: _result.path,
        cached: _result.cached,
        etag: buildEtag(_mtimeMs, _width, _format, cacheStat.size)
    }));
};

const renderThumbnail = function(_serverRoot, _storedPath, _width, _format) {
    const source = resolveSource(_serverRoot, _storedPath);
    if (!source) {
        return Promise.reject(thumbnailError('bad_path', 'Path must stay inside public/'));
    }
    //Stat before the cache lookup: a deleted source must 404 even while its old thumb still exists.
    return fs.stat(source).then((sourceStat) => {
        if (!sourceStat.isFile()) {
            throw thumbnailError('not_image', 'Source is not an image file');
        }
        const cachePath = thumbnailPath(_serverRoot, _storedPath, _width, _format, sourceStat.mtimeMs);

        const pending = inFlight.get(cachePath);
        if (pending) {
            return pending;
        }
        const job = renderOnce(source, cachePath, _width, _format)
            .then((result) => withCacheStat(result, sourceStat.mtimeMs, _width, _format))
            .finally(() => inFlight.delete(cachePath));
        inFlight.set(cachePath, job);
        return job;
    }, (error) => {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
            throw thumbnailError('missing_source', 'Source image not found');
        }
        throw error;
    });
};

module.exports = {
    WIDTHS,
    DEFAULT_WIDTH,
    parseWidth,
    thumbnailPath,
    renderThumbnail
};
