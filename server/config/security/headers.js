const helmet = require('helmet');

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
        middleware(req, res, next);
    };
};

module.exports = createSecurityHeaders;
