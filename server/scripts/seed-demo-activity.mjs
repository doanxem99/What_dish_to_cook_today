//Removable demo activity: five accounts, 40 votes and 15 comments on existing dish posts.
//Seeding talks to the running API. Cleaning talks to MongoDB, because no API path can
//enumerate a user's votes or rewrite a post counter.
//
//Every run needs DEMO_ACTIVITY=yes and --confirm, a non-production NODE_ENV and a database
//whose name contains demo or test. See config/demo/activity.js for the gate.
import activity from '../config/demo/activity.js';

const { DEMO_USERNAMES, DEMO_PASSWORD, checkAllowance, isDemoUsername, cleanQuery } = activity;

const SEED = 20261201;
const VOTES_PER_USER = 8;
const COMMENT_COUNT = 15;

//Short, neutral cooking remarks written for this seeder. No copied text, no personal data.
const COMMENTS = [
    'I add the salt at the end so the vegetables stay crisp.',
    'The sauce thickens quickly, so I keep the heat low.',
    'I cook the aromatics first and add the broth after.',
    'A short rest before slicing keeps the pieces neat.',
    'The pan needs to be hot before the food goes in.',
    'I taste the broth before and after the herbs go in.',
    'Less water this time gave a thicker result.',
    'The edges brown faster than the middle, so I turn it early.',
    'I keep the lid on for the first half of the cooking time.',
    'The herbs go in last to keep their colour.',
    'I mix the dry ingredients before adding the liquid.',
    'The second batch cooked faster than the first.',
    'I used a little less sugar and the flavour was still balanced.',
    'The noodles need a quick rinse after boiling.',
    'The filling holds better when it cools for a few minutes.'
];

const argv = process.argv.slice(2);
const flagValue = function(name) {
    const index = argv.indexOf(name);
    return index === -1 ? undefined : argv[index + 1];
};

const clean = argv.includes('--clean');
const baseUrl = (flagValue('--base-url') || process.env.DEMO_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

const allowance = checkAllowance({ env: process.env, argv });
if (!allowance.ok) {
    console.error('Refusing demo activity:');
    for (const reason of allowance.reasons) {
        console.error(`- ${reason}`);
    }
    process.exit(2);
}

const request = async function(path, { method = 'GET', body, cookie } = {}) {
    const headers = {};
    if (body) {
        headers['content-type'] = 'application/json';
    }
    if (cookie) {
        headers.cookie = cookie;
    }
    const response = await fetch(baseUrl + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined
    });
    const text = await response.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch (error) {
        data = text;
    }
    const cookies = typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [response.headers.get('set-cookie')].filter(Boolean);
    const token = cookies.map(value => value.split(';')[0]).find(value => value.startsWith('token=')) || '';
    return { status: response.status, data, cookie: token };
};

const failure = function(step, result) {
    const detail = result && result.data && (result.data.message || result.data.detail || result.data.status);
    return new Error(`${step} failed (HTTP ${result ? result.status : '?'}): ${detail || 'no detail'}`);
};

//Fixed seed: the same posts receive the same votes and comments on every fresh run.
const mulberry32 = function(seed) {
    let state = seed >>> 0;
    return function() {
        state = (state + 0x6D2B79F5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
};

const shuffled = function(rows, random) {
    const copy = [...rows];
    for (let index = copy.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1));
        [copy[index], copy[swap]] = [copy[swap], copy[index]];
    }
    return copy;
};

const seed = async function() {
    const users = [];
    for (const username of DEMO_USERNAMES) {
        const signup = await request('/api/auth/signup', {
            method: 'POST',
            body: { username, email: `${username}@demo.invalid`, password: DEMO_PASSWORD }
        });
        if (signup.status !== 200) {
            throw failure(`signup ${username} (if it already exists, run --clean first)`, signup);
        }
        const signin = await request('/api/auth/signin', {
            method: 'POST',
            body: { username, password: DEMO_PASSWORD }
        });
        if (signin.status !== 200 || !signin.cookie) {
            throw failure(`signin ${username}`, signin);
        }
        users.push({ username, cookie: signin.cookie });
    }

    const selection = await request('/api/dish/selection');
    if (selection.status !== 200 || !selection.data || !selection.data.isSuccess || !Array.isArray(selection.data.data)) {
        throw failure('load dish selection', selection);
    }

    const posts = [];
    for (const row of selection.data.data) {
        const detail = await request(`/api/dish/profile/get_dish/${row.id}`);
        const postId = detail.data && detail.data.data && detail.data.data.best_post_id;
        if (detail.status === 200 && postId) {
            posts.push(String(postId));
        }
    }
    if (posts.length < VOTES_PER_USER) {
        throw new Error(`only ${posts.length} dish posts with a best post; ${VOTES_PER_USER} are needed for votes`);
    }

    const random = mulberry32(SEED);
    const chosen = shuffled(posts, random);

    let votes = 0;
    const votedPosts = new Set();
    for (let userIndex = 0; userIndex < users.length; userIndex += 1) {
        for (let offset = 0; offset < VOTES_PER_USER; offset += 1) {
            const postId = chosen[(userIndex * 3 + offset) % chosen.length];
            const vote = await request(`/api/dish/profile/vote/${postId}`, {
                method: 'POST',
                cookie: users[userIndex].cookie
            });
            if (vote.status !== 200 || !vote.data || !vote.data.data || vote.data.data.voted !== true) {
                throw failure(`vote ${postId} as ${users[userIndex].username}`, vote);
            }
            votedPosts.add(postId);
            votes += 1;
        }
    }

    let comments = 0;
    const commentPosts = new Set();
    for (let index = 0; index < COMMENT_COUNT; index += 1) {
        const user = users[index % users.length];
        const postId = chosen[(index * 7 + 1) % chosen.length];
        commentPosts.add(postId);
        const comment = await request(`/api/dish/profile/comment/${postId}`, {
            method: 'POST',
            cookie: user.cookie,
            body: { body: COMMENTS[index] }
        });
        if (comment.status !== 200 || !comment.data || !comment.data.data) {
            throw failure(`comment on ${postId} as ${user.username}`, comment);
        }
        comments += 1;
    }

    console.log(`Base URL: ${baseUrl}`);
    console.log(`Users: ${users.map(user => user.username).join(', ')} (${users.length})`);
    console.log(`Votes: ${votes} across ${votedPosts.size} dish posts`);
    console.log(`Comments: ${comments} across ${commentPosts.size} dish posts`);
};

const cleanDemoActivity = async function() {
    const connection = (await import('../config/database/connection.js')).default;
    const { collections, waitForMongo } = connection;

    const connected = await waitForMongo({ attempts: 5, delayMs: 1000 });
    if (!connected) {
        throw new Error(`cannot reach MongoDB at MONGODB_URI`);
    }

    const users = await collections.User.find(cleanQuery(), 'username').lean();
    //Defence in depth: the query already limits this, and a surprise name stops the run.
    const unexpected = users.filter(user => !isDemoUsername(user.username));
    if (unexpected.length > 0) {
        throw new Error(`refusing to clean unknown account(s): ${unexpected.map(user => user.username).join(', ')}`);
    }

    const userIds = users.map(user => String(user._id));
    if (userIds.length === 0) {
        console.log(`Base URL: ${baseUrl}`);
        console.log('No demo accounts found; nothing to clean.');
        await connection.mongoose.disconnect();
        return;
    }

    const owned = { user_id: { $in: userIds } };
    const votes = await collections.Vote.find(owned, 'dish_post_id').lean();
    const comments = await collections.Comment.find(owned, 'dish_post_id').lean();
    const postIds = [...new Set([...votes, ...comments].map(row => String(row.dish_post_id)))];

    const removedVotes = await collections.Vote.deleteMany(owned);
    const removedComments = await collections.Comment.deleteMany(owned);
    const removedUsers = await collections.User.deleteMany(cleanQuery());

    const dishIds = new Set();
    for (const postId of postIds) {
        const [points, commentCount] = await Promise.all([
            collections.Vote.countDocuments({ dish_post_id: postId }),
            collections.Comment.countDocuments({ dish_post_id: postId })
        ]);
        const post = await collections.DishPost.findByIdAndUpdate(
            postId,
            { $set: { points, comments: commentCount } },
            { returnDocument: 'after' }
        );
        if (post && post.dish_id) {
            dishIds.add(String(post.dish_id));
        }
    }

    for (const dishId of dishIds) {
        const best = await collections.DishPost.findOne({ dish_id: dishId }).sort({ points: -1 }).lean();
        await collections.DishPost.updateMany(
            { dish_id: dishId, is_best_post: true },
            { $set: { is_best_post: false } }
        );
        if (!best) {
            await collections.Dish.updateOne({ _id: dishId }, { $set: { best_post_id: '' } });
            continue;
        }
        await collections.DishPost.updateOne({ _id: best._id }, { $set: { is_best_post: true } });
        await collections.Dish.updateOne({ _id: dishId }, { $set: { best_post_id: String(best._id) } });
    }

    await connection.mongoose.disconnect();

    console.log(`Base URL: ${baseUrl}`);
    console.log(`Removed users: ${removedUsers.deletedCount}`);
    console.log(`Removed votes: ${removedVotes.deletedCount}`);
    console.log(`Removed comments: ${removedComments.deletedCount}`);
    console.log(`Recounted posts: ${postIds.length}`);
    console.log(`Recomputed best posts for dishes: ${dishIds.size}`);
};

try {
    if (clean) {
        await cleanDemoActivity();
    } else {
        await seed();
    }
} catch (error) {
    console.error(error.message || error);
    process.exit(1);
}
