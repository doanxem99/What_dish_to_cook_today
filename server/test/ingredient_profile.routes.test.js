const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const { once } = require('node:events');

//Stub the database module so the router can load without MongoDB
const connectionPath = require.resolve('../config/database/connection');
//Detail answers are Mongoose documents; the stub keeps the same toObject() contract.
let stubIngredientPost = null;
require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: {},
        collections: {
            IngredientPost: {
                findById: async () => stubIngredientPost
            }
        }
    }
};

const ingredientProfile = require('../routes/api/ingredient_profile');

//The PATCH route trusted a body-supplied user id and crashed on a missing body.
//Editing an existing post already happens through create_ingredient_post, so the
//route is gone and the endpoint must answer 404.
test('PATCH update_ingredient_post is not exposed', async () => {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/ingredient/profile', ingredientProfile);

    const server = app.listen(0);
    await once(server, 'listening');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    try {
        const response = await fetch(baseUrl + '/api/ingredient/profile/update_ingredient_post', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: '{}'
        });

        assert.strictEqual(response.status, 404);
    } finally {
        server.close();
    }
});

async function fetchIngredientPost() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/ingredient/profile', ingredientProfile);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/ingredient/profile/get_ingredient_post/p1`);
        assert.strictEqual(response.status, 200);
        return response.json();
    } finally {
        server.close();
    }
}

test('an ingredient post with a catalog photo carries its credit', async () => {
    stubIngredientPost = { _id: 'p1', name: 'Tomato', toObject: function() { return { _id: 'p1', name: 'Tomato' }; } };

    const body = await fetchIngredientPost();

    assert.strictEqual(body.data.image_credit.license, 'CC BY 4.0');
    assert.strictEqual(body.data.image_credit.artist, 'George Chernilevsky');
});

test('an ingredient post with a user photo has no credit', async () => {
    stubIngredientPost = { _id: 'p2', name: 'A user ingredient', toObject: function() { return { _id: 'p2', name: 'A user ingredient' }; } };

    const body = await fetchIngredientPost();

    assert.strictEqual(body.data.image_credit, null);
});
