const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const jwt = require('jsonwebtoken');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

//The same envelope every route uses for a failed request.
const RETRY_BODY = { isSuccess: false, detail: 'Too many requests, try again later' };

//Every class names its window, its limit and what it counts.
//Authenticated classes count a user id so one account cannot spend another's budget.
const RULES = {
    auth: { windowMs: 15 * MINUTE, limit: 20, key: 'ip' },
    signup: { windowMs: HOUR, limit: 5, key: 'ip' },
    password: { windowMs: HOUR, limit: 10, key: 'user' },
    comment: { windowMs: HOUR, limit: 30, key: 'user' },
    upload: { windowMs: HOUR, limit: 40, key: 'ip' },
    ai: { windowMs: HOUR, limit: 30, key: 'ip' },
    report: { windowMs: HOUR, limit: 20, key: 'user' },
    global: { windowMs: MINUTE, limit: 600, key: 'ip' }
};

const ipKey = function(req) {
    //ipKeyGenerator groups IPv6 clients by subnet instead of one key per address.
    return 'ip:' + ipKeyGenerator(req.ip);
};

const userKey = function(req) {
    const token = req.cookies && req.cookies.token;
    if (token) {
        try {
            //The token only picks the bucket; verifyToken still authorises the route.
            const decoded = jwt.verify(token, process.env.JWT_SECRET || '');
            if (decoded && decoded.id) {
                return 'user:' + String(decoded.id);
            }
        } catch (_) {
            //A missing, expired or forged cookie falls back to the address bucket.
        }
    }
    return ipKey(req);
};

//Health checks and the built clients have no abuse surface worth blocking.
//Express matches paths case-insensitively, so the checks must too.
const skipGlobal = function(req) {
    const requestPath = (req.path || '').toLowerCase();
    if (!(requestPath === '/api' || requestPath.startsWith('/api/'))) {
        return true;
    }
    return requestPath === '/api/health' || requestPath.startsWith('/api/health/');
};

//storeFor and overrides exist so tests can inject a fake clock and smaller limits.
const createLimiters = function(options = {}) {
    const overrides = options.overrides || {};
    const limiters = {};

    for (const [name, rule] of Object.entries(RULES)) {
        const override = overrides[name] || {};
        const windowMs = override.windowMs ?? rule.windowMs;
        limiters[name] = rateLimit({
            windowMs,
            limit: override.limit ?? rule.limit,
            standardHeaders: 'draft-6',
            legacyHeaders: false,
            message: RETRY_BODY,
            keyGenerator: rule.key === 'user' ? userKey : ipKey,
            ...(name === 'global' ? { skip: skipGlobal } : {}),
            ...(options.storeFor ? { store: options.storeFor(name, windowMs) } : {})
        });
    }

    return limiters;
};

//The state is in-process: a restart clears it and a second instance counts separately.
module.exports = { RULES, createLimiters, ipKey, userKey, skipGlobal };
