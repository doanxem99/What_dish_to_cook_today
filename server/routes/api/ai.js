//Authenticated AI routes. The router answers 404 ai_not_configured when AI_ENABLED
//is off, so a client can hide the assistant instead of showing an error.
const express = require('express');
const router = express.Router();
const aiConfig = require('../../config/ai/config');
const chat = require('../../config/ai/chat');
const events = require('../../config/ai/events');
const { collections } = require('../../config/database/connection');
const { verifyToken } = require('./verifyToken');

const MODES = ['cook', 'walkthrough', 'help'];
const CAPABILITIES = ['read_only', 'prepare', 'act_freely'];
const LOCALES = ['en', 'vi'];
const USER_EVENT_TYPES = ['dish_viewed', 'dish_cooked', 'dish_saved', 'ingredient_picked'];
const MAX_MESSAGE_LENGTH = 2000;

const fail = (res, status, code, message, extra) => res.status(status).send({
    error: { code, message, ...(extra || {}) }
});

const wrap = (handler) => (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch((error) => {
        if (!res.headersSent) {
            fail(res, error.status || 500, error.code || 'server_error', error.message);
        }
    });
};

//The whole surface disappears when the feature is not configured, except the data wipe:
//stored AI rows must stay deletable after an admin switches the assistant off.
router.use((req, res, next) => {
    if (req.method === 'DELETE' && req.path === '/data') {
        return next();
    }
    if (!aiConfig.readConfig().enabled) {
        return fail(res, 404, 'ai_not_configured', 'AI is not enabled');
    }
    return next();
});

router.get('/status', verifyToken, wrap(async (req, res) => {
    const config = aiConfig.readConfig();
    const user = req.current_user;
    const enabled = await aiConfig.isAiRuntimeEnabled();
    const quota = await chat.getQuotaStatus(user, config);
    return res.status(200).send({
        enabled,
        capability: user.ai_capability || 'read_only',
        quota
    });
}));

router.post('/chat', verifyToken, wrap(async (req, res) => {
    const config = aiConfig.readConfig();
    const user = req.current_user;
    const body = req.body || {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    //An empty mode means "infer it"; any other value must be a known mode.
    const mode = body.mode === '' || body.mode === null ? undefined : body.mode;
    const capability = body.capability || user.ai_capability || 'read_only';
    const locale = body.locale || 'en';
    //The client sends only facts the server cannot see: the open dish and the pantry size.
    const context = {};
    if (body.dish_id !== undefined && body.dish_id !== null && body.dish_id !== '') {
        context.dish_id = String(body.dish_id);
    }
    if (body.pantry_count !== undefined && body.pantry_count !== null && Number.isFinite(Number(body.pantry_count))) {
        context.pantry_count = Number(body.pantry_count);
    }

    if (message.length < 1 || message.length > MAX_MESSAGE_LENGTH) {
        return fail(res, 400, 'invalid_message', `message must be 1-${MAX_MESSAGE_LENGTH} characters`);
    }
    if (mode !== undefined && !MODES.includes(mode)) {
        return fail(res, 400, 'invalid_mode', 'mode must be cook, walkthrough or help');
    }
    if (!CAPABILITIES.includes(capability)) {
        return fail(res, 400, 'invalid_capability', 'capability is not recognised');
    }
    if (!LOCALES.includes(locale)) {
        return fail(res, 400, 'invalid_locale', 'locale must be en or vi');
    }

    if (!(await aiConfig.isAiRuntimeEnabled()) || user.ai_disabled === true) {
        return fail(res, 403, 'ai_disabled', 'AI is disabled');
    }
    if (await chat.isMonthlyBudgetReached(config)) {
        return fail(res, 403, 'ai_disabled', 'The AI monthly budget is reached');
    }

    const quota = await chat.getQuotaStatus(user, config);
    if (quota.remaining <= 0) {
        return fail(res, 429, 'quota_reached', 'Daily AI message limit reached', { resets_at: quota.resets_at });
    }

    //Atomic admission: a parallel request that loses the race never reaches the provider.
    const reservation = await chat.reserveQuota(user, config);
    if (!reservation) {
        return fail(res, 429, 'quota_reached', 'Daily AI message limit reached', { resets_at: quota.resets_at });
    }
    try {
        await chat.runChatStream({ res, user, message, mode, context, capability, locale, config, req });
    } finally {
        await chat.releaseQuota(reservation);
    }
}));

router.get('/conversation', verifyToken, wrap(async (req, res) => {
    const config = aiConfig.readConfig();
    const user = req.current_user;
    const conversation = await collections.AiConversation.findOne({ user_id: user._id });
    const messages = conversation
        ? conversation.messages.map((entry) => ({
            role: entry.role,
            content: entry.content || '',
            mode: entry.mode || '',
            mode_source: entry.mode_source || '',
            citations: entry.citations || [],
            tool_summary: entry.tool_summary || null,
            stopped: entry.stopped === true,
            created_at: entry.created_at || null
        }))
        : [];
    const quota = await chat.getQuotaStatus(user, config);
    return res.status(200).send({
        messages,
        capability: user.ai_capability || 'read_only',
        quota
    });
}));

router.delete('/conversation', verifyToken, wrap(async (req, res) => {
    await collections.AiConversation.deleteMany({ user_id: req.current_user._id });
    return res.status(200).send({ status: 'ok' });
}));

//Full AI wipe for the caller: transcript, metrics, quota and chat events, never cooking history.
//The second call is a no-op with zeros, so a retry is safe.
router.delete('/data', verifyToken, wrap(async (req, res) => {
    const userId = req.current_user._id;
    //Keep today's spent count before ai_call goes, or the wipe would reset the daily quota.
    await chat.recordQuotaFloor(req.current_user, aiConfig.readConfig());
    const [conversation, calls, quota, chatEvents] = await Promise.all([
        collections.AiConversation.deleteMany({ user_id: userId }),
        collections.AiCall.deleteMany({ user_id: userId }),
        collections.AiQuota.deleteMany({ user_id: userId }),
        events.clearChatEvents(userId)
    ]);
    return res.status(200).send({
        status: 'ok',
        deleted: {
            conversation: conversation.deletedCount || 0,
            calls: calls.deletedCount || 0,
            quota: quota.deletedCount || 0,
            chat_events: chatEvents || 0
        }
    });
}));

router.post('/capability', verifyToken, wrap(async (req, res) => {
    const capability = req.body && req.body.capability;
    if (!CAPABILITIES.includes(capability)) {
        return fail(res, 400, 'invalid_capability', 'capability is not recognised');
    }
    const user = req.current_user;
    user.ai_capability = capability;
    await user.save();
    return res.status(200).send({ status: 'ok', capability });
}));

router.post('/events', verifyToken, wrap(async (req, res) => {
    const body = req.body || {};
    if (!USER_EVENT_TYPES.includes(body.type)) {
        return fail(res, 400, 'invalid_event', 'type must be dish_viewed, dish_cooked, dish_saved or ingredient_picked');
    }
    if (body.type === 'dish_saved') {
        const result = await events.toggleDishSaved({
            userId: req.current_user._id,
            targetId: body.target_id,
            dishPostId: body.dish_post_id
        });
        if (!result) {
            return fail(res, 400, 'invalid_target', 'target_id does not resolve to a catalog row');
        }
        return res.status(200).send({ status: 'ok', saved: result.saved });
    }
    const row = await events.recordUserEvent({
        userId: req.current_user._id,
        type: body.type,
        targetId: body.target_id,
        dishPostId: body.dish_post_id
    });
    if (!row) {
        return fail(res, 400, 'invalid_target', 'target_id does not resolve to a catalog row');
    }
    return res.status(200).send({ status: 'ok' });
}));

router.get('/events', verifyToken, wrap(async (req, res) => {
    const type = req.query.type;
    if (type !== undefined && !events.EVENT_TYPES.includes(String(type))) {
        return fail(res, 400, 'invalid_event', 'type is not a known user event type');
    }
    const page = Number.parseInt(req.query.page, 10);
    const pageSize = Number.parseInt(req.query.pageSize, 10);
    const targetId = req.query.target_id;
    const result = await events.listUserEvents(req.current_user._id, {
        page: Number.isInteger(page) && page > 0 ? page : 1,
        pageSize: Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 25,
        type: type ? String(type) : null,
        targetId: targetId ? String(targetId) : null
    });
    return res.status(200).send(result);
}));

router.delete('/events', verifyToken, wrap(async (req, res) => {
    const deleted = await events.clearUserEvents(req.current_user._id);
    return res.status(200).send({ status: 'ok', deleted });
}));

module.exports = router;
