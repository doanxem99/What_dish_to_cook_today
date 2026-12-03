const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { once } = require('node:events');

const catalogRoute = require('../routes/api/catalog');

async function stats() {
    const app = express();
    app.use('/api/catalog', catalogRoute);

    const server = app.listen(0);
    await once(server, 'listening');

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/catalog/stats`);
        return { status: response.status, body: await response.json() };
    } finally {
        server.close();
    }
}

test('public stats report catalog counts without admin data', async () => {
    const { status, body } = await stats();

    assert.strictEqual(status, 200);
    assert.strictEqual(body.isSuccess, true);
    assert.deepStrictEqual(Object.keys(body.data).sort(), ['cuisines', 'dishes', 'ingredients']);
    assert.strictEqual(body.data.dishes, 90);
    assert.strictEqual(body.data.ingredients, 101);

    assert.deepStrictEqual(
        body.data.cuisines.map(row => [row.cuisine, row.count]),
        [['vietnamese', 50], ['chinese', 10], ['thai', 10], ['korean', 10], ['japanese', 10]]
    );

    //Counts only: no user, job, audit or admin field may leak into the public payload
    const text = JSON.stringify(body).toLowerCase();
    for (const forbidden of ['users', 'jobs', 'audit', 'admin']) {
        assert.ok(!text.includes(forbidden), `stats payload mentions ${forbidden}`);
    }
});
