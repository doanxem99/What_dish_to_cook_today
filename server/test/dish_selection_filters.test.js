const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { once } = require('node:events');

//Stub the database module so the router can load without MongoDB
const connectionPath = require.resolve('../config/database/connection');

const dishes = [
    { _id: 'd1', name: 'Pad thai', name_vi: 'Pad Thái' },
    { _id: 'd2', name: 'Mapo tofu', name_vi: 'Đậu hũ ma bà' },
    { _id: 'd3', name: 'Beef noodle soup', name_vi: 'Phở bò' },
    { _id: 'd4', name: "Grandma's mystery stew", name_vi: null },
    { _id: 'd5', name: 'Green curry', name_vi: 'Cà ri xanh' }
];

//The unknown-time row comes first so sorting cannot pass by accident
const posts = [
    //d4 ties d3 on points but comes first here, so a stable points sort would reverse the name order
    { dish_id: 'd4', ingredients: ['i9'], short_detail: 'Unknown dish', profile_image: 'public/gallery/mystery.jpg', points: 12 },
    { dish_id: 'd2', ingredients: ['i4', 'i5'], short_detail: 'Sichuan tofu', profile_image: '', points: 0 },
    { dish_id: 'd3', ingredients: ['i6', 'i7', 'i8'], short_detail: 'Beef pho', profile_image: 'public/gallery/pho-bo.jpg', points: 12 },
    { dish_id: 'd1', ingredients: ['i1', 'i2', 'i3'], short_detail: 'Thai noodles', profile_image: 'public/gallery/pad-thai.jpg', points: 7 },
    { dish_id: 'd5', ingredients: ['i10', 'i11'], short_detail: 'Thai curry', profile_image: '', points: 2 }
];

const ingredientNames = {
    i1: 'Rice noodle', i2: 'Tamarind', i3: 'Peanuts',
    i4: 'Tofu', i5: 'Doubanjiang',
    i6: 'Beef', i7: 'Ginger', i8: 'Star anise',
    i9: 'Mystery', i10: 'Coconut milk', i11: 'Green curry paste'
};

require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: {},
        collections: {
            Dish: {
                find: async () => dishes
            },
            DishPost: {
                find: async () => posts
            },
            Ingredient: {
                find: async () => Object.entries(ingredientNames).map(([id, name]) => ({ _id: id, name }))
            },
            User: {
                findOne: async () => null
            }
        }
    }
};

const dishSelection = require('../routes/api/dish_selection');

async function board(path) {
    const app = express();
    app.use('/api/dish/selection', dishSelection);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/dish/selection${path}`);
        return { status: response.status, body: await response.json() };
    } finally {
        server.close();
    }
}

test('cuisine and max_time narrow the board and stay combined', async () => {
    const { status, body } = await board('?cuisine=thai&max_time=30');

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body.data.map(row => row.name), ['Pad thai']);

    //max_time alone also drops the 45-minute Thai dish and the unknown-time row
    const timeOnly = await board('?max_time=30&sort=name');
    assert.deepStrictEqual(timeOnly.body.data.map(row => row.name), ['Mapo tofu', 'Pad thai']);
});

test('min_time keeps only rows at or above the lower edge', async () => {
    const { status, body } = await board('?min_time=61&sort=name');

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body.data.map(row => row.name), ['Beef noodle soup']);
});

test('cookable returns only rows with no missing ingredient', async () => {
    const { status, body } = await board('/ingredients/i1-i2-i3?cookable=1');

    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body.data.map(row => row.name), ['Pad thai']);
});

test('missing caps the number of absent ingredients', async () => {
    const { body } = await board('/ingredients/i1-i2-i3?missing=1');

    assert.deepStrictEqual(body.data.map(row => row.name), ['Pad thai', "Grandma's mystery stew"]);
    for (const row of body.data) {
        assert.ok(row.missing_ids.length <= 1);
    }
});

test('photo and sort=quickest order and filter as named', async () => {
    const { body } = await board('?photo=1&sort=quickest');

    //The stub starts with the unknown-time row; quickest must move it last
    assert.deepStrictEqual(body.data.map(row => row.name), ['Pad thai', 'Beef noodle soup', "Grandma's mystery stew"]);
    assert.deepStrictEqual(body.data.map(row => row.cook_time_minutes), [30, 180, null]);
    assert.ok(body.data.every(row => row.profile_image));

    //Without the photo filter the 45-minute Thai dish sorts between 30 and 180
    const all = await board('?sort=quickest');
    assert.deepStrictEqual(all.body.data.map(row => row.name), ['Mapo tofu', 'Pad thai', 'Green curry', 'Beef noodle soup', "Grandma's mystery stew"]);
});

test('sort=name orders the board by name', async () => {
    const { body } = await board('?sort=name');

    assert.deepStrictEqual(body.data.map(row => row.name), ['Beef noodle soup', "Grandma's mystery stew", 'Green curry', 'Mapo tofu', 'Pad thai']);
});

test('limit caps the board after the filters run', async () => {
    //The 45-minute Thai curry is filtered out before the single row is kept
    const filtered = await board('?cuisine=thai&max_time=30&limit=1');
    assert.deepStrictEqual(filtered.body.data.map(row => row.name), ['Pad thai']);

    //Limit is applied to the ordered result, not to the database query
    const ordered = await board('?sort=name&limit=2');
    assert.deepStrictEqual(ordered.body.data.map(row => row.name), ['Beef noodle soup', "Grandma's mystery stew"]);
});

test('limit outside 1 to 100 or not an integer answers 400', async () => {
    for (const limit of ['0', '101', '2.5', 'many']) {
        const { status, body } = await board(`?limit=${limit}`);
        assert.strictEqual(status, 400, limit);
        assert.strictEqual(body.isSuccess, false);
        assert.ok(body.detail);
    }
});

test('sort=votes ranks by points then name', async () => {
    const all = await board('?sort=votes');
    assert.deepStrictEqual(all.body.data.map(row => row.name), [
        'Beef noodle soup',
        "Grandma's mystery stew",
        'Pad thai',
        'Green curry',
        'Mapo tofu'
    ]);

    const top = await board('?sort=votes&limit=3');
    assert.deepStrictEqual(top.body.data.map(row => row.name), [
        'Beef noodle soup',
        "Grandma's mystery stew",
        'Pad thai'
    ]);
});

test('a dish with no catalog metadata stays in an unfiltered board', async () => {
    const { body } = await board('');

    const unknown = body.data.find(row => row.name === "Grandma's mystery stew");
    assert.ok(unknown);
    assert.strictEqual(unknown.cuisine, null);
    assert.strictEqual(unknown.cook_time_minutes, null);
});

test('unknown cuisine or a non-numeric time answers 400', async () => {
    const badCuisine = await board('?cuisine=italian');
    assert.strictEqual(badCuisine.status, 400);
    assert.strictEqual(badCuisine.body.isSuccess, false);
    assert.ok(badCuisine.body.detail);

    const badTime = await board('?max_time=soon');
    assert.strictEqual(badTime.status, 400);
    assert.strictEqual(badTime.body.isSuccess, false);
    assert.ok(badTime.body.detail);

    const badMinTime = await board('?min_time=soon');
    assert.strictEqual(badMinTime.status, 400);
    assert.strictEqual(badMinTime.body.isSuccess, false);
    assert.ok(badMinTime.body.detail);
});
