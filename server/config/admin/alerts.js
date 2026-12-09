const APP_NAME = 'what-dish';
const DETAIL_MAX = 200;
const TIMEOUT_MS = 3000;
const THROTTLE_MS = 60 * 1000;

//One line, no stack, no credentials. Call sites pass a safe summary; this is the belt to that braces.
const SECRETS = /\b(token|cookie|authorization|password|secret|api[_-]?key)\b\s*[:=]\s*\S+/gi;

//A database outage fails thousands of requests; one socket per event+route per minute is enough.
const lastSentAt = new Map();
const droppedByKey = new Map();

const resetThrottle = function() {
    lastSentAt.clear();
    droppedByKey.clear();
};

const throttleDropped = function() {
    return new Map(droppedByKey);
};

const redact = function(value) {
    return String(value === undefined || value === null ? '' : value)
        .split(/\r?\n/)[0]
        .replace(/\bBearer\s+\S+/gi, '[redacted]')
        .replace(SECRETS, '$1 [redacted]')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, DETAIL_MAX);
};

const buildPayload = function(event, detail, now) {
    return {
        app: APP_NAME,
        event: String(event || ''),
        detail: redact(detail),
        at: new Date(now === undefined ? Date.now() : now).toISOString()
    };
};

//Fire-and-forget at every call site; awaiting the returned promise is only for tests.
//options: {route, now} - route scopes the throttle, now is the fake clock tests use.
const sendAlert = async function(event, detail, options) {
    const url = String(process.env.ALERT_WEBHOOK_URL || '').trim();
    if (!url) {
        return null;
    }
    const opts = options || {};
    const now = Number.isFinite(opts.now) ? opts.now : Date.now();
    const key = `${event || ''}:${opts.route || ''}`;
    const previous = lastSentAt.get(key);
    if (previous !== undefined && now - previous < THROTTLE_MS) {
        const dropped = (droppedByKey.get(key) || 0) + 1;
        droppedByKey.set(key, dropped);
        console.debug(`Alert ${key} throttled (${dropped} dropped).`);
        return null;
    }
    lastSentAt.set(key, now);

    const payload = buildPayload(event, detail, now);
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });
        if (!response.ok) {
            console.debug(`Alert webhook answered ${response.status}; ignored.`);
        }
        return payload;
    } catch (error) {
        //A monitoring endpoint must never take the site down.
        console.debug(`Alert webhook failed: ${error.message}`);
        return null;
    }
};

//A 503 is deliberate unavailability (maintenance, translation unset), not an incident.
const statusAlertMiddleware = function(req, res, next) {
    res.on('finish', () => {
        if (res.statusCode < 500 || res.statusCode === 503) {
            return;
        }
        //Path only: a query string can carry a token, and the body can carry user text.
        sendAlert('http_5xx', `${req.method} ${req.path} ${res.statusCode}`, { route: req.path });
    });
    next();
};

module.exports = {
    APP_NAME,
    DETAIL_MAX,
    THROTTLE_MS,
    buildPayload,
    sendAlert,
    statusAlertMiddleware,
    resetThrottle,
    throttleDropped
};
