const test = require('node:test');
const assert = require('node:assert');

const { hideTarget } = require('../config/moderation/hide');

//A tiny collection fake: the helper only uses these calls, so the test reads like the spec.
const fakeDb = function(state) {
    const calls = { commentUpdates: [], postUpdates: [], dishUpdates: [], bestLookups: [] };
    return {
        calls,
        collections: {
            Comment: {
                findById: async () => state.comment || null,
                updateOne: async (filter, update) => {
                    calls.commentUpdates.push({ filter, update });
                    return { matchedCount: state.commentExists ? 1 : 0 };
                }
            },
            DishPost: {
                findById: async (id) => (state.post && String(state.post._id) === String(id)
                    ? state.post
                    : (state.parentPost && String(state.parentPost._id) === String(id) ? state.parentPost : null)),
                updateOne: async (filter, update) => {
                    calls.postUpdates.push({ filter, update });
                    return { matchedCount: 1 };
                },
                findOne: (filter) => {
                    calls.bestLookups.push(filter);
                    return { sort: async (spec) => {
                        calls.bestLookups.push(spec);
                        return state.next || null;
                    } };
                }
            },
            Dish: {
                findByIdAndUpdate: async (id, update) => {
                    calls.dishUpdates.push({ id, update });
                    return update;
                }
            }
        }
    };
};

test('hiding a comment sets only the hidden flag and names the passages to drop', async () => {
    const db = fakeDb({
        commentExists: true,
        comment: { _id: 'c1', dish_post_id: 'p1' },
        parentPost: { _id: 'p1', dish_id: 'd1' }
    });

    const result = await hideTarget(db.collections, 'comment', 'c1');

    assert.deepStrictEqual(result, {
        found: true,
        affected: [
            { target_type: 'dish_post', target_id: 'p1' },
            { target_type: 'dish', target_id: 'd1' }
        ]
    });
    assert.deepStrictEqual(db.calls.commentUpdates, [{ filter: { _id: 'c1' }, update: { $set: { hidden: true } } }]);
    assert.deepStrictEqual(db.calls.postUpdates, []);
});

test('hiding a missing comment reports that nothing matched', async () => {
    const db = fakeDb({ commentExists: false });

    const result = await hideTarget(db.collections, 'comment', 'c1');

    assert.deepStrictEqual(result, { found: false, affected: [] });
});

test('hiding a best post moves the best flag to the next visible post by points', async () => {
    const post = { _id: 'p1', dish_id: 'd1', is_best_post: true };
    const next = { _id: 'p2', dish_id: 'd1', points: 9 };
    const db = fakeDb({ post, next });

    const result = await hideTarget(db.collections, 'dish_post', 'p1');

    assert.deepStrictEqual(result, {
        found: true,
        affected: [
            { target_type: 'dish_post', target_id: 'p1' },
            { target_type: 'dish', target_id: 'd1' }
        ]
    });
    assert.deepStrictEqual(db.calls.postUpdates[0], {
        filter: { _id: 'p1' },
        update: { $set: { hidden: true, is_best_post: false } }
    });
    //The replacement query sees the hidden exclusion and skips the hidden row itself
    assert.deepStrictEqual(db.calls.bestLookups[0], {
        dish_id: 'd1',
        hidden: { $ne: true },
        _id: { $ne: 'p1' }
    });
    assert.deepStrictEqual(db.calls.bestLookups[1], { points: -1 });
    assert.deepStrictEqual(db.calls.postUpdates[1], {
        filter: { _id: 'p2' },
        update: { $set: { is_best_post: true } }
    });
    assert.deepStrictEqual(db.calls.dishUpdates, [
        { id: 'd1', update: { best_post_id: 'p2' } }
    ]);
});

test('hiding the only visible best post clears the dish and asks for an update', async () => {
    const post = { _id: 'p1', dish_id: 'd1', is_best_post: true };
    const db = fakeDb({ post, next: null });

    await hideTarget(db.collections, 'dish_post', 'p1');

    assert.deepStrictEqual(db.calls.dishUpdates, [
        { id: 'd1', update: { best_post_id: '', is_need_update: true } }
    ]);
});

test('hiding a post that was not the best post leaves the dish best post alone', async () => {
    const post = { _id: 'p2', dish_id: 'd1', is_best_post: false };
    const db = fakeDb({ post });

    await hideTarget(db.collections, 'dish_post', 'p2');

    assert.deepStrictEqual(db.calls.dishUpdates, []);
    assert.deepStrictEqual(db.calls.postUpdates[0].update, { $set: { hidden: true, is_best_post: false } });
});

test('hiding an unknown target type changes nothing', async () => {
    const db = fakeDb({});

    const result = await hideTarget(db.collections, 'user', 'u1');

    assert.deepStrictEqual(result, { found: false, affected: [] });
    assert.deepStrictEqual(db.calls.commentUpdates, []);
});
