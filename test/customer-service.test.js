const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const cds = require('@sap/cds');

// Starts the app with S/4 mocked from srv/external/data, in memory: no credentials needed.
const server = cds.test('serve', 'all', '--with-mocks', '--in-memory').in(path.join(__dirname, '..'));

const get = async (url) => {
  const res = await fetch(server.url + url);
  assert.equal(res.status, 200, `GET ${url} -> ${res.status}`);
  return res.json();
};

test('lists the S/4 customers', async () => {
  const data = await get('/customers/Customers?$orderby=ID');
  const ids = data.value.map((c) => c.ID);
  assert.deepEqual(ids, ['10100001', '10100002', '10100003', '10100004', '10100005', '10100006']);
});

test('exposes the fields the list shows', async () => {
  const data = await get("/customers/Customers('10100004')");
  assert.equal(data.Name, 'Blue Harbor Foods');
  assert.equal(data.AccountGroup, 'CPD');
});

test('is read-only', async () => {
  const res = await fetch(server.url + '/customers/Customers', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ID: '1', Name: 'New' }),
  });
  assert.ok(res.status >= 400, `POST should be refused, got ${res.status}`);
});
