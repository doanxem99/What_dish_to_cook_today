//Hiding content is shared by the report queue actions. The caller owns audit and report state.
const hideTarget = async function(collections, targetType, targetId) {
    if (targetType === 'comment') {
        const result = await collections.Comment.updateOne(
            { _id: targetId },
            { $set: { hidden: true } }
        );
        return { found: Number(result && (result.matchedCount || result.n)) > 0 };
    }

    if (targetType !== 'dish_post') {
        return { found: false };
    }

    const post = await collections.DishPost.findById(targetId);
    if (!post) {
        return { found: false };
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

    return { found: true };
};

module.exports = { hideTarget };
