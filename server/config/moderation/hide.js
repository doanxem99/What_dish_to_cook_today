//Hiding content is shared by the report queue actions. The caller owns audit, report state
//and removing the listed assistant passages.
const hideTarget = async function(collections, targetType, targetId) {
    if (targetType === 'comment') {
        const result = await collections.Comment.updateOne(
            { _id: targetId },
            { $set: { hidden: true } }
        );
        const found = Number(result && (result.matchedCount || result.n)) > 0;
        const affected = [];
        const comment = found ? await collections.Comment.findById(targetId) : null;
        if (comment && comment.dish_post_id) {
            affected.push({ target_type: 'dish_post', target_id: String(comment.dish_post_id) });
            const post = await collections.DishPost.findById(String(comment.dish_post_id));
            if (post && post.dish_id) {
                affected.push({ target_type: 'dish', target_id: String(post.dish_id) });
            }
        }
        return { found, affected };
    }

    if (targetType !== 'dish_post') {
        return { found: false, affected: [] };
    }

    const post = await collections.DishPost.findById(targetId);
    if (!post) {
        return { found: false, affected: [] };
    }

    await collections.DishPost.updateOne(
        { _id: post._id },
        { $set: { hidden: true, is_best_post: false } }
    );

    if (post.is_best_post) {
        //The next best visible post takes over; with none the dish asks to be rebuilt
        const next = await collections.DishPost.findOne({
            dish_id: post.dish_id,
            hidden: { $ne: true },
            _id: { $ne: post._id }
        }).sort({ points: -1 });

        if (next) {
            await collections.DishPost.updateOne(
                { _id: next._id },
                { $set: { is_best_post: true } }
            );
            await collections.Dish.findByIdAndUpdate(post.dish_id, { best_post_id: String(next._id) });
        } else {
            await collections.Dish.findByIdAndUpdate(post.dish_id, { best_post_id: '', is_need_update: true });
        }
    }

    const affected = [{ target_type: 'dish_post', target_id: String(post._id) }];
    if (post.dish_id) {
        affected.push({ target_type: 'dish', target_id: String(post.dish_id) });
    }
    return { found: true, affected };
};

module.exports = { hideTarget };
