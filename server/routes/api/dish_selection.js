const express = require('express');
const router = express.Router();
const database = require('../../config/database/connection');
const { dishMeta } = require('../../config/catalog/index');
const { parseFilters, applyFilters } = require('../../config/dish_filters');

//The seed tools author their posts as this user; anything else is a user contribution
const SEED_ADMIN_USERNAME = 'moonshine@gmail.com';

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
                //Votes on the best post: the home page ranks popular rows on this
                "points": Number(post.points) || 0,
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
    //No cap: filters run after the query and must see every best post
    const filter = { is_best_post: true, hidden: { $ne: true } };
    if (_ingredientIds.length > 0) {
        filter.ingredients = { $in: _ingredientIds };
    }
    const dishPosts = await database.collections.DishPost.find(
        filter,
        "dish_id ingredients short_detail short_detail_vi profile_image servings nutrition points"
    );

    return toPreviews(dishPosts, _ingredientIds, _filters);
}

const findDishSelection = async function(_filters){
    return findDishSelectionByIds([], _filters);
}

const findHomemadeDishSelection = async function(_filters){
    const seedAdmin = await database.collections.User.findOne({ username: SEED_ADMIN_USERNAME }, '_id');
    if (!seedAdmin) {
        //Without the seed admin the filter would show seed content as homemade
        return [];
    }

    const seedAdminId = seedAdmin._id.toString();
    const dishPosts = await database.collections.DishPost.find(
        { is_best_post: true, hidden: { $ne: true }, user_id: { $exists: true, $nin: ['unknow', seedAdminId] } },
        "dish_id user_id short_detail short_detail_vi profile_image servings nutrition"
    );

    //Belt and braces: a legacy ObjectId-typed user id slips past the string filter
    return toPreviews(dishPosts.filter(post =>
        post.user_id != null &&
        String(post.user_id) !== 'unknow' &&
        String(post.user_id) !== seedAdminId
    ), [], _filters);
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
        res.send({ 'isSuccess': true, 'data': await findHomemadeDishSelection(parseFilters(req.query)) });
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
