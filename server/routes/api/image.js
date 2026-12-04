const express = require('express');
const path = require('path');
const { parseWidth, renderThumbnail } = require('../../config/image/thumbnails');

const CACHE_HEADER = 'public, max-age=31536000, immutable';

const formatForRequest = function(_request) {
    return (_request.headers.accept || '').toLowerCase().includes('image/webp') ? 'webp' : 'jpeg';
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
            if (error.code === 'busy') {
                return fail(res, 503, error.message);
            }
            console.error('Thumbnail render failed: ' + error.message);
            return fail(res, 500, 'Could not render thumbnail');
        }

        res.set('Cache-Control', CACHE_HEADER);
        res.vary('Accept');
        res.type(format === 'webp' ? 'image/webp' : 'image/jpeg');
        //The cache lives in a dot folder, which send() skips by default.
        res.sendFile(thumbnail.path, { dotfiles: 'allow' });
    });

    return router;
};
