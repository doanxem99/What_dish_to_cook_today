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

const thumbnailPath = function(_serverRoot, _storedPath, _width, _format) {
    const extension = FORMAT_EXTENSION[_format];
    if (!extension) {
        throw thumbnailError('bad_format', 'Unknown thumbnail format ' + _format);
    }
    const normalised = normaliseStoredPath(_storedPath);
    //Hash the resolved spelling so public/p/a.jpg, public/./p/a.jpg and public/p/../p/a.jpg share one file.
    const keyPath = normalised ? path.posix.normalize(normalised) : _storedPath;
    const key = crypto.createHash('sha256')
        .update(keyPath + '|' + _width + '|' + _format)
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
    const pipeline = sharp(_source).rotate().resize({ width: _width, withoutEnlargement: true });
    return _format === 'webp'
        ? pipeline.webp({ quality: WEBP_QUALITY })
        : pipeline.jpeg({ quality: JPEG_QUALITY });
};

const renderOnce = async function(_source, _cachePath, _width, _format) {
    if (await fs.pathExists(_cachePath)) {
        if (!reportedHits.has(_cachePath)) {
            reportedHits.add(_cachePath);
            console.log('Thumbnail cache hit: ' + path.basename(_cachePath));
        }
        return { path: _cachePath, cached: true };
    }

    let sourceStat;
    try {
        sourceStat = await fs.stat(_source);
    } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
            throw thumbnailError('missing_source', 'Source image not found');
        }
        throw error;
    }
    if (!sourceStat.isFile()) {
        throw thumbnailError('not_image', 'Source is not an image file');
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
        if (typeof error.code === 'string' && /^E[A-Z]+$/.test(error.code)) {
            throw error;
        }
        throw thumbnailError('not_image', 'Source is not a decodable image');
    } finally {
        releaseRenderSlot();
    }
    return { path: _cachePath, cached: false };
};

const renderThumbnail = function(_serverRoot, _storedPath, _width, _format) {
    const source = resolveSource(_serverRoot, _storedPath);
    if (!source) {
        return Promise.reject(thumbnailError('bad_path', 'Path must stay inside public/'));
    }
    const cachePath = thumbnailPath(_serverRoot, _storedPath, _width, _format);

    const pending = inFlight.get(cachePath);
    if (pending) {
        return pending;
    }
    const job = renderOnce(source, cachePath, _width, _format)
        .finally(() => inFlight.delete(cachePath));
    inFlight.set(cachePath, job);
    return job;
};

module.exports = {
    WIDTHS,
    DEFAULT_WIDTH,
    parseWidth,
    thumbnailPath,
    renderThumbnail
};
