const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');

process.env.JWT_SECRET = 'test-secret';

const DISH_ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const INGREDIENT_ID = 'cccccccccccccccccccccccc';
const POST_ID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const ROLE_NAMES = {
    'r-user': 'user',
    'r-editor': 'editor',
    'r-admin': 'admin'
};

const accounts = {
    plain: { _id: 'u-plain', username: 'plain', roles: ['r-user'] },
    editor: { _id: 'u-editor', username: 'editor', roles: ['r-user', 'r-editor'] },
    admin: { _id: 'u-admin', username: 'admin', roles: ['r-user', 'r-admin'] }
};

//Stub the database and the file moves so both routers load and run without MongoDB or disk.
const connectionPath = require.resolve('../config/database/connection');
const fileActionPath = require.resolve('../config/file/file_action');

const audits = [];

require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: {},
        collections: {
            User: {
                findOne: ({ _id }) => ({
                    populate: async () => Object.values(accounts).find(user => user._id === _id) || null
                })
            },
            Role: {
                find: async ({ _id }) => {
                    const wanted = _id.$in.map(String);
                    return Object.entries(ROLE_NAMES)
                        .filter(([id]) => wanted.includes(id))
                        .map(([id, name]) => ({ name }));
                }
            },
            Dish: {
                create: async () => ({ _id: DISH_ID }),
                findByIdAndUpdate: async () => ({})
            },
            DishPost: {
                create: async doc => ({ ...doc, _id: POST_ID }),
                findOneAndUpdate: async () => ({ _id: POST_ID }),
                findByIdAndUpdate: async () => ({}),
                updateMany: async () => ({})
            },
            Ingredient: {
                create: async () => ({ _id: INGREDIENT_ID }),
                findByIdAndUpdate: async () => ({})
            },
            IngredientPost: {
                create: async doc => ({ ...doc, _id: POST_ID }),
                findOneAndUpdate: async () => ({ _id: POST_ID }),
                findByIdAndUpdate: async () => ({}),
                updateMany: async () => ({})
            },
            AuditLog: {
                create: async doc => {
                    audits.push(doc);
                    return doc;
                }
            }
        }
    }
};

require.cache[fileActionPath] = {
    id: fileActionPath,
    filename: fileActionPath,
    loaded: true,
    exports: {
        findFilePathsAndMove: (data, root, temp, folder, callback) => callback(data)
    }
};

const dishProfile = require('../routes/api/dish_profile');
const ingredientProfile = require('../routes/api/ingredient_profile');

async function post(path, account, body) {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/dish/profile', dishProfile);
    app.use('/api/ingredient/profile', ingredientProfile);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const headers = { 'content-type': 'application/json' };
        if (account) {
            const token = jwt.sign({ id: accounts[account]._id }, process.env.JWT_SECRET, { expiresIn: 60 });
            headers.cookie = `token=${token}`;
        }
        const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
        });
        return { status: response.status, body: await response.json() };
    } finally {
        server.close();
    }
}

const dishBody = () => ({ name: 'Test dish', ingredients: [], display_blocks: [] });
const ingredientBody = () => ({ name: 'Test ingredient', display_blocks: [] });
const dishPostBody = () => ({ dish_id: DISH_ID, data: { name: 'Test dish', ingredients: [], display_blocks: [] } });
const ingredientPostBody = () => ({ ingredient_id: INGREDIENT_ID, ingredient_name: 'Test ingredient', data: { name: 'Test ingredient', display_blocks: [] } });

test('a plain user cannot create a dish', async () => {
    const answer = await post('/api/dish/profile/create_dish', 'plain', dishBody());
    assert.strictEqual(answer.status, 403);
    assert.deepStrictEqual(answer.body, { isSuccess: false, detail: 'Editor role required' });
});

test('a plain user cannot create an ingredient', async () => {
    const answer = await post('/api/ingredient/profile/create_ingredient', 'plain', ingredientBody());
    assert.strictEqual(answer.status, 403);
    assert.deepStrictEqual(answer.body, { isSuccess: false, detail: 'Editor role required' });
});

test('an editor can create a dish and an ingredient', async () => {
    const dish = await post('/api/dish/profile/create_dish', 'editor', dishBody());
    assert.strictEqual(dish.status, 200);
    assert.strictEqual(dish.body.status, 0);

    const ingredient = await post('/api/ingredient/profile/create_ingredient', 'editor', ingredientBody());
    assert.strictEqual(ingredient.status, 200);
    assert.strictEqual(ingredient.body.status, 0);
});

test('an admin can create a dish and an ingredient', async () => {
    const dish = await post('/api/dish/profile/create_dish', 'admin', dishBody());
    assert.strictEqual(dish.status, 200);
    assert.strictEqual(dish.body.status, 0);

    const ingredient = await post('/api/ingredient/profile/create_ingredient', 'admin', ingredientBody());
    assert.strictEqual(ingredient.status, 200);
    assert.strictEqual(ingredient.body.status, 0);
});

test('a plain user can still post a version of a dish and of an ingredient', async () => {
    const dish = await post('/api/dish/profile/create_dish_post', 'plain', dishPostBody());
    assert.strictEqual(dish.status, 200);
    assert.strictEqual(dish.body.status, 0);

    const ingredient = await post('/api/ingredient/profile/create_ingredient_post', 'plain', ingredientPostBody());
    assert.strictEqual(ingredient.status, 200);
    assert.strictEqual(ingredient.body.status, 0);
});

test('the create routes still require a session', async () => {
    const dish = await post('/api/dish/profile/create_dish', null, dishBody());
    assert.strictEqual(dish.status, 401);
});
