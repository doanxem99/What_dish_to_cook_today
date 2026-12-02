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

function ingredientPost(name, profileImage) {
    return {
        _id: 'p1',
        name: name,
        profile_image: profileImage,
        toObject: function() { return { _id: 'p1', name: name, profile_image: profileImage }; }
    };
}

test('an ingredient post with a catalog photo carries its credit', async () => {
    stubIngredientPost = ingredientPost('Tomato', 'public/pictures/ingredients/tomato.jpg');

    const body = await fetchIngredientPost();

    assert.strictEqual(body.data.image_credit.license, 'CC BY 4.0');
    assert.strictEqual(body.data.image_credit.artist, 'George Chernilevsky');
});

test('an ingredient post with a user photo has no credit', async () => {
    stubIngredientPost = ingredientPost('A user ingredient', 'public/gallery/ingredients/1/1/0.png');

    const body = await fetchIngredientPost();

    assert.strictEqual(body.data.image_credit, null);
});

test('a catalog name with a user-uploaded photo has no credit', async () => {
    stubIngredientPost = ingredientPost('Tomato', 'public/gallery/ingredients/1/1/0.png');

    const body = await fetchIngredientPost();

    assert.strictEqual(body.data.image_credit, null);
});
