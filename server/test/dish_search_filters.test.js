const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { once } = require('node:events');

//Stub the database module so the router can load without MongoDB
const connectionPath = require.resolve('../config/database/connection');

const thaiNames = ['Pad thai', 'Green curry', 'Massaman curry', 'Tom yum'];
const calls = { dishFilter: null, postCandidates: 0, postLimit: null };

//Hundreds of rows sit ahead of the Thai rows, so filtering before the caps matters
const dishes = [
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

const posts = dishes.map(dish => ({
    _id: dish.best_post_id,
    short_detail: 'A dish',
    short_detail_vi: null,
    profile_image: 'public/gallery/dish.jpg',
    ingredients: [`i-${dish._id}`]
}));

require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: {},
        collections: {
            Dish: {
                find: async (filter) => {
                    calls.dishFilter = filter;
                    const names = filter.name && filter.name.$in;
                    return names ? dishes.filter(dish => names.includes(dish.name)) : dishes;
                }
            },
            DishPost: {
                find: (filter) => {
                    const ids = new Set((filter._id.$in || []).map(String));
                    const rows = posts.filter(post => ids.has(String(post._id)));
                    calls.postCandidates = rows.length;
                    return {
                        limit: async (value) => {
                            calls.postLimit = value;
                            return rows.slice(0, value);
                        }
                    };
                }
            }
        }
    }
};

const dishSearch = require('../routes/api/dish_search');

async function search(path) {
    calls.dishFilter = null;
    calls.postCandidates = 0;
    calls.postLimit = null;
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

    assert.strictEqual(calls.postCandidates, dishes.length);
    assert.strictEqual(calls.postLimit, 200);
    assert.strictEqual(body.length, 24);

    const filtered = await search('/keyword/soup?cuisine=thai');
    assert.deepStrictEqual(filtered.body.map(row => row.name), thaiNames);
});

test('search applies max_time, sort and row metadata', async () => {
    const { body } = await search('/keyword/soup?max_time=30&sort=name');

    assert.deepStrictEqual(body.map(row => row.name), ['Pad thai', 'Tom yum']);
    assert.deepStrictEqual(body.map(row => row.cook_time_minutes), [30, 30]);
});

test('search rejects an unknown cuisine with the shared 400 shape', async () => {
    const { status, body } = await search('/keyword/soup?cuisine=italian');

    assert.strictEqual(status, 400);
    assert.strictEqual(body.isSuccess, false);
    assert.ok(body.detail);
});
