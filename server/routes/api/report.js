const express = require('express');
const router = express.Router();
const database = require('../../config/database/connection');
const profileEnum = require('../../config/enum/profile_enum');
const { verifyToken } = require('./verifyToken');

const TARGET_TYPES = ['comment', 'dish_post'];
const REASONS = ['spam', 'abuse', 'wrong', 'other'];
const NOTE_MAX = 500;
const OBJECT_ID = /^[a-f0-9]{24}$/i;

const reject = function(res, code, detail) {
    return res.status(code).send({
        'status' : profileEnum.ProfileStatus_PostCreate.Exception,
        'status_code': code,
        'detail' : detail
    });
};

const targetExists = async function(targetType, targetId) {
    const row = targetType === 'comment'
        ? await database.collections.Comment.findById(targetId)
        : await database.collections.DishPost.findById(targetId);
    return Boolean(row);
};

//A report is private: the answer names no reporter and no stored report.
router.post('/', verifyToken, async function(req, res) {
    const body = req.body || {};
    const targetType = typeof body.target_type === 'string' ? body.target_type : '';
    //ObjectId hex is case-insensitive; store one spelling so the unique index holds
    const targetId = typeof body.target_id === 'string' ? body.target_id.trim().toLowerCase() : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';
    const hasNote = body.note !== undefined && body.note !== null;
    const note = typeof body.note === 'string' ? body.note.trim() : '';

    if (!TARGET_TYPES.includes(targetType)) {
        return reject(res, 400, 'target_type must be comment or dish_post');
    }
    if (!OBJECT_ID.test(targetId)) {
        return reject(res, 400, 'target_id must be a database id');
    }
    if (!REASONS.includes(reason)) {
        return reject(res, 400, 'reason must be spam, abuse, wrong or other');
    }
    if (hasNote && typeof body.note !== 'string') {
        return reject(res, 400, 'note must be text');
    }
    if (note.length > NOTE_MAX) {
        return reject(res, 400, 'note must be at most ' + NOTE_MAX + ' characters');
    }

    try {
        if (!await targetExists(targetType, targetId)) {
            return reject(res, 404, 'Reported content not found');
        }

        const reporterId = req.body.userid;
        const existing = await database.collections.Report.findOne({
            reporter_id: reporterId,
            target_type: targetType,
            target_id: targetId
        });
        if (existing) {
            return res.status(200).send({ 'status' : 'ok' });
        }

        try {
            await database.collections.Report.create({
                target_type: targetType,
                target_id: targetId,
                reporter_id: reporterId,
                reason: reason,
                note: note,
                status: 'open',
                created_at: new Date(),
                updated_at: new Date()
            });
        } catch (err) {
            //A concurrent first report hit the unique index: the row exists, so answer the same
            if (!(err && err.code === 11000)) {
                throw err;
            }
        }

        res.status(200).send({ 'status' : 'ok' });
    } catch (err) {
        res.status(500).send({
            'status' : profileEnum.ProfileStatus_PostCreate.Exception,
            'status_code': profileEnum.Status_Code_Website.InternalServerError,
            'detail' : err.toString()
        });
    }
});

module.exports = router;
