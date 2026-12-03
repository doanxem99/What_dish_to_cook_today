const express = require('express');
const router = express.Router();
const database = require('../../config/database/connection');
const { dishMeta, dishNamesMatching } = require('../../config/catalog/index');
const { parseFilters, applyFilters } = require('../../config/dish_filters');

//shortcut: capped candidates instead of pagination; add a paginated query when the catalog outgrows a few hundred dishes
const CANDIDATE_LIMIT = 200;

//Escape user input so a keyword like "a.*b" is matched as plain text
const escapeRegex = function(_text){
    return String(_text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

//Optional pantry ids let cookable and missing mean the same as on the selection board
const selectedIds = function(query){
    return String(query.ingredient_ids || '').split('-').filter(id => id.length > 0);
}

const findDishsByKeyword = async function(_keyword, _filters, _selectedIds = [])
{
    //- Find with keyword in English or Vietnamese
    //- Only get result have bestPost
    const selected = new Set(_selectedIds.map(String));
    const nameFilter = { "$regex": escapeRegex(_keyword), "$options": "i" };
    const query = { $or: [ { name: nameFilter }, { name_vi: nameFilter } ], best_post_id: { $exists: true, $ne: "" } };
    //Cuisine and time narrow the dish query itself, so catalog matches are not left past a candidate cap
    const names = dishNamesMatching(_filters.cuisine, _filters.max_time);
    if (names) {
        query.name = { $in: names };
    }
    const dishs = await database.collections.Dish.find(query, 'name name_vi best_post_id');

    const dishPosts = await database.collections.DishPost.find(
        { _id: { $in: dishs.map(dish => dish.best_post_id) } },
        'short_detail short_detail_vi profile_image ingredients'
    ).limit(CANDIDATE_LIMIT);
    const dishPostDetails = new Map(dishPosts.map(post => [post._id.toString(), post]));

    const rows = dishs.map(dish => {
        const post = dishPostDetails.get(dish.best_post_id.toString());
        const ingredientIds = ((post && post.ingredients) || []).map(String);
        const matchedIds = ingredientIds.filter(id => selected.has(id));
        const meta = dishMeta(dish.name);
        return {
            "id" : dish._id,
            "name" : dish.name,
            "name_vi" : dish.name_vi || null,
            "short_detail" : post ? post.short_detail : null,
            "short_detail_vi" : post ? (post.short_detail_vi || null) : null,
            "profile_image" : post ? (post.profile_image || null) : null,
            "match_count" : matchedIds.length,
            "total_ingredients" : ingredientIds.length,
            "matched_ids" : matchedIds,
            "missing_ids" : ingredientIds.filter(id => !selected.has(id)),
            "cuisine" : meta ? meta.cuisine : null,
            "cook_time_minutes" : meta ? meta.cook_time_minutes : null,
        };
    });

    return applyFilters(rows, _filters).slice(0, 24);
}

const sendList = async function(res, _task) {
    try {
        res.status(200).send(await _task());
    } catch (_err) {
        if (_err.statusCode === 400) {
            res.status(400).send({ 'isSuccess': false, 'detail': _err.detail });
            return;
        }
        res.status(400).send(_err.toString());
    }
}

const search = function(req, keyword) {
    return findDishsByKeyword(keyword, parseFilters(req.query), selectedIds(req.query));
}

router.get('/', function(req, res){
    sendList(res, () => search(req, ""));
});

router.get('/keyword', function(req, res){
    sendList(res, () => search(req, ""));
});

router.get('/keyword/:keyword', function(req, res){
    sendList(res, () => search(req, req.params.keyword));
});

//export this router to use in our index.js
module.exports = router;
