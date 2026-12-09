const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');

//The real app is loaded once; only its database is replaced, so the mounts are under test.
process.env.JWT_SECRET = 'rate-limit-app-secret';

const connectionPath = require.resolve('../config/database/connection');

const user = {
    _id: 'u1',
    username: 'ana',
    email: 'ana@example.com',
    //A real hash so the password route reaches its comparison instead of throwing.
    password: bcrypt.hashSync('old-password', 4),
    roles: [],
    is_disabled: false,
    must_change_password: false,
    ai_disabled: false,
    save: async function() { return this; }
};

class StubModel {
    constructor(document) {
        Object.assign(this, document);
        this._id = this._id || 'stub-id';
    }
    async save() { return this; }
}

class FakeUser extends StubModel {
    static findOne(filter) {
        //Sign-in ($or) and duplicate checks (username/email) see no account.
        if (!filter || filter.$or || filter.username || filter.email || filter.key) {
            return Promise.resolve(null);
        }
        //verifyToken expects a query that only needs populate().
        return { populate: async () => user };
    }
    static find() { return []; }
}

class FakeRole extends StubModel {
    static findOne() { return Promise.resolve({ _id: 'role-user', name: 'user' }); }
    static find() { return Promise.resolve([]); }
}

class FakeSetting extends StubModel {
    static findOne() { return Promise.resolve(null); }
}

class FakeDishPost extends StubModel {
    static findById() { return Promise.resolve(null); }
}

const models = { User: FakeUser, Role: FakeRole, Setting: FakeSetting, DishPost: FakeDishPost };

function genericModel(name) {
    if (!models[name]) {
        class Generic extends StubModel {}
        Generic.findOne = async () => null;
        Generic.findById = async () => null;
        Generic.find = async () => [];
        Generic.findOneAndUpdate = async () => null;
        Generic.updateOne = async () => ({ modifiedCount: 0 });
        Generic.deleteMany = async () => ({ deletedCount: 0 });
        Generic.deleteOne = async () => ({ deletedCount: 0 });
        Generic.countDocuments = async () => 0;
        Generic.aggregate = async () => [];
        Generic.create = async (document) => new Generic(document);
        models[name] = Generic;
    }
    return models[name];
}

require.cache[connectionPath] = {
    id: connectionPath,
    filename: connectionPath,
    loaded: true,
    exports: {
        mongoose: require('mongoose'),
        waitForMongo: async () => true,
        default_roles: [],
        collections: new Proxy({}, { get: (target, name) => genericModel(name) })
    }
};

const app = require('../app');

let server;
let baseUrl;
const cookie = 'token=' + jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { expiresIn: '1h' });

test.before(async () => {
    server = app.listen(0);
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

async function post(path, body, headers = {}) {
    return fetch(baseUrl + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body)
    });
}

test('the auth mount blocks the 21st sign-in from one address', async () => {
    for (let attempt = 1; attempt <= 20; attempt += 1) {
        const response = await post('/api/auth/signin', { username: 'nobody', password: 'wrong' });
        assert.strictEqual(response.status, 401, `attempt ${attempt}`);
    }
    const blocked = await post('/api/auth/signin', { username: 'nobody', password: 'wrong' });
    assert.strictEqual(blocked.status, 429);
    assert.strictEqual(blocked.headers.get('retry-after'), '900');
});

test('the signup mount blocks the 6th account from one address', async () => {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
        const response = await post('/api/auth/signup', {
            username: `new-${attempt}`,
            email: `new-${attempt}@example.com`,
            password: 'a-password'
        });
        assert.strictEqual(response.status, 200, `attempt ${attempt}`);
    }
    const blocked = await post('/api/auth/signup', {
        username: 'new-6',
        email: 'new-6@example.com',
        password: 'a-password'
    });
    assert.strictEqual(blocked.status, 429);
});

test('the password mount blocks the 11th change for one user', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
        const response = await post('/api/auth/password', {
            current_password: 'wrong',
            new_password: 'another'
        }, { cookie });
        assert.strictEqual(response.status, 400, `attempt ${attempt}`);
    }
    const blocked = await post('/api/auth/password', {
        current_password: 'wrong',
        new_password: 'another'
    }, { cookie });
    assert.strictEqual(blocked.status, 429);
});

test('the comment mount blocks the 31st post for one user', async () => {
    for (let attempt = 1; attempt <= 30; attempt += 1) {
        const response = await post('/api/dish/profile/comment/000000000000000000000000', {
            body: 'probe'
        }, { cookie });
        assert.strictEqual(response.status, 404, `attempt ${attempt}`);
    }
    const blocked = await post('/api/dish/profile/comment/000000000000000000000000', {
        body: 'probe'
    }, { cookie });
    assert.strictEqual(blocked.status, 429);

    //Deleting a comment must not spend the posting budget.
    const removal = await fetch(`${baseUrl}/api/dish/profile/comment/000000000000000000000002`, {
        method: 'DELETE',
        headers: { cookie }
    });
    assert.strictEqual(removal.status, 404);
});

test('the report mount blocks the 21st report for one user', async () => {
    const body = {
        target_type: 'comment',
        target_id: '000000000000000000000000',
        reason: 'spam'
    };
    for (let attempt = 1; attempt <= 20; attempt += 1) {
        const response = await post('/api/report', body, { cookie });
        //The stub database has no such comment, so the limiter is what the test observes
        assert.strictEqual(response.status, 404, `attempt ${attempt}`);
    }
    const blocked = await post('/api/report', body, { cookie });
    assert.strictEqual(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});

test('the upload mount answers 429 before it reads the body', async () => {
    for (let attempt = 1; attempt <= 40; attempt += 1) {
        const response = await post('/api/gallery_upload/temporary', {});
        assert.strictEqual(response.status, 401, `attempt ${attempt}`);
    }

    //A declared megabyte with only one chunk sent: a limiter after the body reader would hang.
    const blocked = await new Promise((resolve, reject) => {
        let settled = false;
        const request = http.request({
            hostname: '127.0.0.1',
            port: server.address().port,
            path: '/api/gallery_upload/temporary',
            method: 'POST',
            headers: {
                cookie,
                'content-type': 'multipart/form-data; boundary=probe',
                'content-length': '1000000'
            }
        }, (response) => {
            const chunks = [];
            response.on('data', (chunk) => chunks.push(chunk));
            response.on('end', () => {
                settled = true;
                request.destroy();
                resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString() });
            });
        });
        request.setTimeout(3000, () => {
            request.destroy();
            reject(new Error('upload limiter waited for the body'));
        });
        request.on('error', (error) => {
            if (!settled) reject(error);
        });
        request.write('--probe\r\n');
    });

    assert.strictEqual(blocked.status, 429);
    assert.deepStrictEqual(JSON.parse(blocked.body), {
        isSuccess: false,
        detail: 'Too many requests, try again later'
    });
});

test('the global mount counts malformed JSON and then blocks', async () => {
    let sawBadRequest = false;
    let blocked = null;

    for (let attempt = 1; attempt <= 700; attempt += 1) {
        const response = await fetch(`${baseUrl}/api/dish/selection`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: '{'
        });
        if (response.status === 400) {
            sawBadRequest = true;
        }
        if (response.status === 429) {
            blocked = response;
            break;
        }
    }

    assert.strictEqual(sawBadRequest, true, 'malformed JSON must still answer 400');
    assert.ok(blocked, 'the global limiter must answer 429');
    const retryAfter = Number(blocked.headers.get('retry-after'));
    assert.ok(Number.isInteger(retryAfter) && retryAfter > 0 && retryAfter <= 60);
});
