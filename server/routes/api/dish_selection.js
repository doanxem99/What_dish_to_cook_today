const express = require('express');
const router = express.Router();
const database = require('../../config/database/connection');
const { dishMeta } = require('../../config/catalog/index');

//The seed tools author their posts as this user; anything else is a user contribution
const SEED_ADMIN_USERNAME = 'moonshine@gmail.com';
const CUISINES = ['vietnamese', 'chinese', 'thai', 'korean', 'japanese'];

//Bad filter input is the client's fault, so answer 400 instead of the route's usual 500
const filterError = function(detail) {
    const err = new Error(detail);
    err.statusCode = 400;
    err.detail = detail;
    return err;
}

const truthy = function(value) {
    return value === '1' || value === 'true';
}

const parseFilters = function(query) {
    const filters = { cuisine: null, max_time: null, cookable: false, missing: null, photo: false, sort: 'match' };

    if (query.cuisine) {
        filters.cuisine = String(query.cuisine);
        if (!CUISINES.includes(filters.cuisine)) {
            throw filterError(`unknown cuisine "${filters.cuisine}"`);
        }
    }
    if (query.max_time !== undefined && query.max_time !== '') {
        filters.max_time = Number(query.max_time);
        if (!Number.isFinite(filters.max_time)) {
            throw filterError(`max_time must be a number, got "${query.max_time}"`);
        }
    }
    if (query.missing !== undefined && query.missing !== '') {
        filters.missing = Number(query.missing);
        if (!Number.isFinite(filters.missing) || filters.missing < 0) {
            throw filterError(`missing must be a non-negative number, got "${query.missing}"`);
        }
    }
    filters.cookable = truthy(query.cookable);
    filters.photo = truthy(query.photo);
    if (['name', 'quickest', 'match'].includes(query.sort)) {
        filters.sort = query.sort;
    }
    return filters;
}

const applyFilters = function(rows, filters) {
    const kept = rows.filter(row => {
        const meta = row.cuisine ? { cuisine: row.cuisine, cook_time_minutes: row.cook_time_minutes } : null;
        if (filters.cuisine && (!meta || meta.cuisine !== filters.cuisine)) {
            return false;
        }
        if (filters.max_time !== null && (!meta || !(meta.cook_time_minutes <= filters.max_time))) {
            return false;
        }
        if (filters.cookable && row.missing_ids.length !== 0) {
            return false;
        }
        if (filters.missing !== null && row.missing_ids.length > filters.missing) {
            return false;
        }
        if (filters.photo && !row.profile_image) {
            return false;
        }
        return true;
    });

    if (filters.sort === 'quickest') {
        return kept.sort((a, b) => (a.cook_time_minutes == null ? Infinity : a.cook_time_minutes) - (b.cook_time_minutes == null ? Infinity : b.cook_time_minutes));
    }
    if (filters.sort === 'name') {
        return kept.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    }
    return kept.sort((a, b) => b.match_count - a.match_count);
}

const toPreviews = async function(_dishPosts, _selectedIds = [], _filters = parseFilters({})) {
    const selected = new Set(_selectedIds.map(String));
    const dishes = await database.collections.Dish.find(
        { _id: { $in: _dishPosts.map(post => post.dish_id) } },
        "name name_vi"
    );
    const dishById = new Map(dishes.map(dish => [dish._id.toString(), dish]));

    const previews = _dishPosts
        .filter(post => dishById.has(post.dish_id.toString()))
        .map(post => {
            const dish = dishById.get(post.dish_id.toString());
            const ingredientIds = (post.ingredients || []).map(String);
            const matchedIds = ingredientIds.filter(id => selected.has(id));
            const meta = dishMeta(dish.name);
            return {
                "id": dish._id,
                "name": dish.name,
                "name_vi": dish.name_vi || null,
                "short_detail": post.short_detail,
                "short_detail_vi": post.short_detail_vi || null,
                "profile_image": post.profile_image,
                "servings": post.servings || null,
                "nutrition": post.nutrition || null,
                //How much of the dish the cook already has; the board ranks on this
                "match_count": matchedIds.length,
                "total_ingredients": ingredientIds.length,
                "matched_ids": matchedIds,
                "missing_ids": ingredientIds.filter(id => !selected.has(id)),
                "cuisine": meta ? meta.cuisine : null,
                "cook_time_minutes": meta ? meta.cook_time_minutes : null,
            };
        });

    //Name every ingredient so a compact row can list them, and so the row can say what is missing
    const allIds = [...new Set(previews.flatMap(preview => [...(preview.matched_ids || []), ...(preview.missing_ids || [])]))];
    if (allIds.length > 0) {
        const rows = await database.collections.Ingredient.find(
            { _id: { $in: allIds } },
            "name name_vi"
        );
        const byId = new Map(rows.map(row => [row._id.toString(), row]));
        for (const preview of previews) {
            const allIdsForRow = [...(preview.matched_ids || []), ...(preview.missing_ids || [])];
            preview.ingredients_detail = allIdsForRow
                .map(id => byId.get(String(id)))
                .filter(Boolean)
                .map(row => ({ id: row._id, name: row.name, name_vi: row.name_vi || null }));
            preview.missing = (preview.missing_ids || [])
                .map(id => byId.get(String(id)))
                .filter(Boolean)
                .map(row => ({ id: row._id, name: row.name, name_vi: row.name_vi || null }));
        }
    }

    return applyFilters(previews, _filters);
}

const findDishSelectionByIds = async function(_ingredientIds, _filters){
    //- Read all dish post is best post and contain _ingredientId
    //Limit 10 item
    const filter = { is_best_post: true };
    if (_ingredientIds.length > 0) {
        filter.ingredients = { $in: _ingredientIds };
    }
    const dishPosts = await database.collections.DishPost.find(
        filter,
        "dish_id ingredients short_detail short_detail_vi profile_image servings nutrition"
    ).limit(100);

    return toPreviews(dishPosts, _ingredientIds, _filters);
}

const findDishSelection = async function(_filters){
    return findDishSelectionByIds([], _filters);
}

const findHomemadeDishSelection = async function(){
    const seedAdmin = await database.collections.User.findOne({ username: SEED_ADMIN_USERNAME }, '_id');
    if (!seedAdmin) {
        //Without the seed admin the filter would show seed content as homemade
        return [];
    }

    const seedAdminId = seedAdmin._id.toString();
    const dishPosts = await database.collections.DishPost.find(
        { is_best_post: true, user_id: { $exists: true, $nin: ['unknow', seedAdminId] } },
        "dish_id user_id short_detail short_detail_vi profile_image servings nutrition"
    ).limit(24);

    //Belt and braces: a legacy ObjectId-typed user id slips past the string filter
    return toPreviews(dishPosts.filter(post =>
        post.user_id != null &&
        String(post.user_id) !== 'unknow' &&
        String(post.user_id) !== seedAdminId
    ));
}

const sendError = function(res, err) {
    if (err.statusCode === 400) {
        res.status(400).send({ 'isSuccess': false, 'detail': err.detail });
        return;
    }
    res.status(500).send({ 'isSuccess': false, 'status': err.toString() });
}

router.get('/', async function(req, res){
    try {
        res.send({ 'isSuccess': true, 'data': await findDishSelection(parseFilters(req.query)) });
    } catch (err) {
        sendError(res, err);
    }
});
router.get('/ingredients/', async function(req, res){
    try {
        res.send({ 'isSuccess': true, 'data': await findDishSelection(parseFilters(req.query)) });
    } catch (err) {
        sendError(res, err);
    }
});
router.get('/homemade', async function(req, res){
    try {
        res.send({ 'isSuccess': true, 'data': await findHomemadeDishSelection() });
    } catch (err) {
        sendError(res, err);
    }
});
router.get('/ingredients/:ingredientIds', async function(req, res){
    try {
        const ingredientIds = req.params.ingredientIds.split('-').filter(id => id.length > 0);
        res.send({ 'isSuccess': true, 'data': await findDishSelectionByIds(ingredientIds, parseFilters(req.query)) });
    } catch (err) {
        sendError(res, err);
    }
});

//export this router to use in our index.js
module.exports = router;
