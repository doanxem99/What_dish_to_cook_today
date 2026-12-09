const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { once } = require('node:events');

//Stub the database module so the router can load without MongoDB
const connectionPath = require.resolve('../config/database/connection');

const thaiNames = ['Pad thai', 'Green curry', 'Massaman curry', 'Tom yum'];
const calls = { dishFilter: null, dishLimit: null, postCandidates: 0, postFilter: null };

//This dish is inside the cap but its post is missing, so only the drop branch hides it
const noPostDish = { _id: 'lost', name: 'Missing post soup', name_vi: null, best_post_id: 'missing-post' };

//Hundreds of rows sit ahead of the Thai rows, so filtering before the caps matters
const dishes = [
    noPostDish,
    ...Array.from({ length: 240 }, (_, index) => ({
        _id: `u${index}`,
        name: `Mystery dish ${index}`,
        name_vi: null,
        best_post_id: `up${index}`
    })),
    ...thaiNames.map((name, index) => ({
        _id: `t${index}`,
        name,
        name_vi: null,
        best_post_id: `tp${index}`
    }))
];

const posts = dishes.filter(dish => dish._id !== noPostDish._id).map(dish => ({
    _id: dish.best_post_id,
    dish_id: dish._id,
    short_detail: 'A dish',
    short_detail_vi: null,
    profile_image: 'public/gallery/dish.jpg',
    //Only this post truly has no ingredients; every other row must not fake that state
    ingredients: dish._id === 'u0' ? [] : [`i-${dish._id}`]
}));

require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: {},
        collections: {
            Dish: {
                find: (filter) => {
                    calls.dishFilter = filter;
                    const names = filter.name && filter.name.$in;
                    const rows = names ? dishes.filter(dish => names.includes(dish.name)) : dishes;
                    return {
                        limit: async (value) => {
                            calls.dishLimit = value;
                            return rows.slice(0, value);
                        }
                    };
                }
            },
            DishPost: {
                find: async (filter) => {
                    calls.postFilter = filter;
                    const dishIds = new Set((filter.dish_id.$in || []).map(String));
                    const postIds = new Set((filter._id.$in || []).map(String));
                    const rows = posts.filter(post => dishIds.has(String(post.dish_id)) && postIds.has(String(post._id)));
                    calls.postCandidates = rows.length;
                    return rows;
                }
            }
        }
    }
};

const dishSearch = require('../routes/api/dish_search');

async function search(path) {
    calls.dishFilter = null;
    calls.dishLimit = null;
    calls.postCandidates = 0;
    calls.postFilter = null;
    const app = express();
    app.use('/api/dish/search', dishSearch);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/dish/search${path}`);
        return { status: response.status, body: await response.json() };
    } finally {
        server.close();
    }
}

test('search filters before the response cap', async () => {
    const { status, body } = await search('/keyword/soup?cuisine=thai');

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body.map(row => row.name), thaiNames);
    assert.ok(body.every(row => row.cuisine === 'thai'));
    //The filter reached the dish query, not only the response rows
    assert.ok(calls.dishFilter.name.$in.includes('Pad thai'));
    assert.ok(!calls.dishFilter.name.$in.includes('Mapo tofu'));
});

test('search bounds candidates before the 24-row slice', async () => {
    const { body } = await search('/keyword/soup');

    assert.strictEqual(calls.dishLimit, 200);
    //One of the 200 candidates has no post in the stub
    assert.strictEqual(calls.postCandidates, 199);
    assert.strictEqual(body.length, 24);
    //A hidden best post is not a search candidate
    assert.deepStrictEqual(calls.postFilter.hidden, { $ne: true });

    const filtered = await search('/keyword/soup?cuisine=thai');
    assert.deepStrictEqual(filtered.body.map(row => row.name), thaiNames);
});

test('a dish beyond the cap cannot fake an empty ingredient list', async () => {
    const { body } = await search('/keyword/soup?cookable=1');

    //Only Mystery dish 0 truly has no ingredients; rows past the dish cap never produce a row
    assert.deepStrictEqual(body.map(row => row.name), ['Mystery dish 0']);
    assert.deepStrictEqual(body.filter(row => row.total_ingredients === 0).map(row => row.name), ['Mystery dish 0']);
    assert.ok(body.every(row => row.name !== 'Mystery dish 220'));
});

test('a dish whose post is not loaded produces no row', async () => {
    const { body } = await search('/keyword/soup?cookable=1');

    assert.ok(body.every(row => row.name !== noPostDish.name));
    assert.deepStrictEqual(body.map(row => row.name), ['Mystery dish 0']);
});

test('search applies max_time, sort and row metadata', async () => {
    const { body } = await search('/keyword/soup?max_time=30&sort=name');

    assert.deepStrictEqual(body.map(row => row.name), ['Pad thai', 'Tom yum']);
    assert.deepStrictEqual(body.map(row => row.cook_time_minutes), [30, 30]);
});

test('search applies the lower time edge before the slice', async () => {
    const over = await search('/keyword/curry?min_time=61');

    assert.deepStrictEqual(over.body.map(row => row.name), ['Massaman curry']);
    //The lower edge reached the dish query, so the cap is not spent on short dishes
    assert.ok(calls.dishFilter.name.$in.includes('Massaman curry'));
    assert.ok(!calls.dishFilter.name.$in.includes('Green curry'));

    const middle = await search('/keyword/curry?min_time=31&max_time=60');
    assert.deepStrictEqual(middle.body.map(row => row.name), ['Green curry']);
});

test('search rejects a non-numeric min_time with the shared 400 shape', async () => {
    const { status, body } = await search('/keyword/soup?min_time=soon');

    assert.strictEqual(status, 400);
    assert.strictEqual(body.isSuccess, false);
    assert.ok(body.detail);
});

test('search rejects an unknown cuisine with the shared 400 shape', async () => {
    const { status, body } = await search('/keyword/soup?cuisine=italian');

    assert.strictEqual(status, 400);
    assert.strictEqual(body.isSuccess, false);
    assert.ok(body.detail);
});
