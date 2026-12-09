const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const { once } = require('node:events');

//Stub the database module so the router can load without MongoDB
const connectionPath = require.resolve('../config/database/connection');
//Detail answers are Mongoose documents; the stub keeps the same toObject() contract.
let stubDishPost = null;
require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: {},
        collections: {
            DishPost: {
                findById: async () => stubDishPost,
                updateOne: async () => ({ acknowledged: true })
            },
            User: {
                findById: async () => ({ username: 'ana' })
            }
        }
    }
};

const dishProfile = require('../routes/api/dish_profile');

async function fetchDishPost() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/dish/profile', dishProfile);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/dish/profile/get_dish_post/p1`);
        assert.strictEqual(response.status, 200);
        return response.json();
    } finally {
        server.close();
    }
}

function dishPost(name, profileImage, hidden = false) {
    return {
        _id: 'p1',
        name: name,
        profile_image: profileImage,
        user_id: 'u1',
        hidden: hidden,
        toObject: function() { return { _id: 'p1', name: name, profile_image: profileImage, user_id: 'u1', hidden: hidden }; }
    };
}

test('a dish post with the catalog photo carries its credit', async () => {
    stubDishPost = dishPost('Hue beef noodle soup', 'public/pictures/dishes/bun-bo-hue.jpg');

    const body = await fetchDishPost();

    assert.strictEqual(body.data.image_credit.license, 'CC BY 3.0');
    assert.strictEqual(body.data.image_credit.artist, 'Kham Tran - www.khamtran.com');
});

test('a catalog name with a user-uploaded photo has no credit', async () => {
    stubDishPost = dishPost('Hue beef noodle soup', 'public/gallery/dishes/1/1/0.png');

    const body = await fetchDishPost();

    assert.strictEqual(body.data.image_credit, null);
});

test('a dish name with no catalog photo has no credit', async () => {
    stubDishPost = dishPost('A user dish with no photo', 'public/gallery/dishes/1/1/0.png');

    const body = await fetchDishPost();

    assert.strictEqual(body.data.image_credit, null);
});

test('a hidden dish post stays readable with the hidden flag', async () => {
    stubDishPost = dishPost('Hue beef noodle soup', 'public/gallery/dishes/1/1/0.png', true);

    const body = await fetchDishPost();

    assert.strictEqual(body.data.is_hidden, true);
});
