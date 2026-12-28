const { test } = require('node:test');
const assert = require('node:assert');

const { receiptStatus } = require('../utils/receiptCheck');

test('verifies only a total equal to the amount', () => {
    assert.strictEqual(receiptStatus('{"total": 42.5}', 42.5), 'verified');
    assert.strictEqual(receiptStatus('```json\n{"total": 42.50}\n```', 42.5), 'verified');
    assert.strictEqual(receiptStatus('{"total": 42.51}', 42.5), 'invalid');
    assert.strictEqual(receiptStatus('{"total": null}', 42.5), 'invalid');
    assert.strictEqual(receiptStatus('{"total": "42.50"}', 42.5), 'invalid');
});

test('throws on a reply that cannot be read so the check is marked failed', () => {
    assert.throws(() => receiptStatus('The total is 42.50', 42.5));
    assert.throws(() => receiptStatus('{total: 42.5}', 42.5));
});
