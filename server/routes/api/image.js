const express = require('express');
const path = require('path');
const { parseWidth, renderThumbnail } = require('../../config/image/thumbnails');

const CACHE_HEADER = 'public, max-age=86400, stale-while-revalidate=604800';

//If-None-Match is a comma list; a weak validator compares equal to its strong form.
const ifNoneMatchMatches = function(_header, _etag) {
    if (typeof _header !== 'string') {
        return false;
    }
    const strip = (_value) => _value.trim().replace(/^W\//i, '');
    const target = strip(_etag);
    return _header.split(',').some((entry) => {
        const value = entry.trim();
        return value === '*' || strip(value) === target;
    });
};

//Parse the q value of an explicit image/webp entry: "image/webp;q=0" means no WebP.
const acceptsWebp = function(_header) {
    if (typeof _header !== 'string') {
        return false;
    }
    for (const entry of _header.toLowerCase().split(',')) {
        const parts = entry.split(';');
        if (parts[0].trim() !== 'image/webp') {
            continue;
        }
        const quality = parts.slice(1).map(part => part.trim()).find(part => part.startsWith('q='));
        if (!quality) {
            return true;
        }
        const value = Number(quality.slice(2));
        return Number.isFinite(value) ? value > 0 : true;
    }
    return false;
};

const formatForRequest = function(_request) {
    return acceptsWebp(_request.headers.accept) ? 'webp' : 'jpeg';
};

const fail = function(_response, _status, _detail) {
    _response.status(_status).send({ isSuccess: false, detail: _detail });
};

module.exports = function createImageRouter(_options) {
    const serverRoot = _options.serverRoot || path.join(__dirname, '..', '..');
    const router = express.Router();

    router.get('/thumb', async function(req, res) {
        const storedPath = req.query.path;
        if (typeof storedPath !== 'string') {
            return fail(res, 400, 'path is required');
        }
        const width = parseWidth(req.query.w);
        if (width === null) {
            return fail(res, 400, 'w must be one of 160, 320, 480, 640, 960');
        }
        const format = formatForRequest(req);

        let thumbnail;
        try {
            thumbnail = await renderThumbnail(serverRoot, storedPath, width, format);
        } catch (error) {
            if (error.code === 'bad_path') {
                return fail(res, 400, error.message);
            }
            if (error.code === 'missing_source') {
                return fail(res, 404, error.message);
            }
            if (error.code === 'not_image') {
                return fail(res, 422, error.message);
            }
            if (error.code === 'too_large') {
                return fail(res, 422, error.message);
            }
            if (error.code === 'busy') {
                return fail(res, 503, error.message);
            }
            console.error('Thumbnail render failed: ' + error.message);
            return fail(res, 500, 'Could not render thumbnail');
        }

        res.set('Cache-Control', CACHE_HEADER);
        res.vary('Origin');
        res.vary('Accept');
        res.set('ETag', thumbnail.etag);
        res.type(format === 'webp' ? 'image/webp' : 'image/jpeg');
        if (ifNoneMatchMatches(req.headers['if-none-match'], thumbnail.etag)) {
            return res.status(304).end();
        }
        //The cache lives in a dot folder, which send() skips by default.
        res.sendFile(thumbnail.path, { dotfiles: 'allow' });
    });

    return router;
};
