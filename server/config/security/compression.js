const compression = require('compression');

//Re-encoding a JPEG or WebP costs CPU and usually makes the file larger.
const MEDIA_TYPE = /^(image|video)\//i;

const createCompression = function() {
    return compression({
        threshold: 1024,
        filter: function(req, res) {
            //Thumbnails are already compressed images even when the type is unset.
            if (req.path === '/api/image/thumb' || req.path.startsWith('/api/image/thumb/')) {
                return false;
            }
            const type = res.getHeader('Content-Type');
            if (typeof type === 'string' && MEDIA_TYPE.test(type)) {
                return false;
            }
            //A gzip stream buffers tokens until the compressor flushes; SSE must stay incremental.
            if (typeof type === 'string' && type.toLowerCase().startsWith('text/event-stream')) {
                return false;
            }
            return compression.filter(req, res);
        }
    });
};

module.exports = createCompression;
