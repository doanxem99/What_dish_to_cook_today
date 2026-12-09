const helmet = require('helmet');

//Stored images are loaded by the Vite dev client from another origin (:5173 -> :3000),
//so only these two fixture paths may be read cross-origin.
const CROSS_ORIGIN_PATHS = ['/public', '/api/image'];

const servesCrossOriginImage = function(requestPath) {
    const path = (requestPath || '').toLowerCase();
    return CROSS_ORIGIN_PATHS.some(prefix => path === prefix || path.startsWith(prefix + '/'));
};

//Both clients ship inline bootstrap scripts, so CSP and COEP stay off.
//HSTS is set only behind a TLS-terminating proxy; plain localhost must stay usable.
const createSecurityHeaders = function(env = process.env) {
    const middleware = helmet({
        contentSecurityPolicy: false,
        crossOriginEmbedderPolicy: false,
        frameguard: { action: 'deny' },
        strictTransportSecurity: env.TRUST_PROXY === '1' ? undefined : false
    });

    return function securityHeaders(req, res, next) {
        //Express advertises itself before middleware runs; helmet also removes it.
        res.removeHeader('X-Powered-By');
        middleware(req, res, (error) => {
            //Helmet set same-origin above; images need to cross the dev-server origin.
            if (servesCrossOriginImage(req.path)) {
                res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            }
            next(error);
        });
    };
};

module.exports = createSecurityHeaders;
