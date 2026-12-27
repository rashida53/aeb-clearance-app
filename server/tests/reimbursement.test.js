const { test } = require('node:test');
const assert = require('node:assert');

const {
    CATEGORIES,
    cleanCategory,
    cleanAmount,
    cleanDate,
    cleanText,
    cleanZelle,
    isReceiptForMember,
} = require('../utils/reimbursement');

test('accepts a subcategory only under its own umoor', () => {
    assert.deepStrictEqual(cleanCategory('FMB', 'Thaali'), { umoor: 'FMB', subcategory: 'Thaali' });
    assert.throws(() => cleanCategory('FMB', 'Network'));
    assert.throws(() => cleanCategory('Unknown', 'Event'));
    assert.strictEqual(CATEGORIES.length, 12);
});

test('rounds amounts to cents and rejects non-positive values', () => {
    assert.strictEqual(cleanAmount(12.345), 12.35);
    assert.strictEqual(cleanAmount(25000), 25000);
    assert.throws(() => cleanAmount(0));
    assert.throws(() => cleanAmount(0.001));
    assert.throws(() => cleanAmount(-5));
    assert.throws(() => cleanAmount(NaN));
});

test('requires text within the length limit', () => {
    assert.strictEqual(cleanText('  Flowers  ', 'Description', 10), 'Flowers');
    assert.throws(() => cleanText('   ', 'Description', 10));
    assert.throws(() => cleanText('x'.repeat(11), 'Description', 10));
});

test('normalises Zelle emails and US mobile numbers', () => {
    assert.strictEqual(cleanZelle(' Name@Example.com '), 'name@example.com');
    assert.strictEqual(cleanZelle('(512) 555-0100'), '5125550100');
    assert.strictEqual(cleanZelle('+1 512.555.0100'), '5125550100');
    assert.throws(() => cleanZelle('555-0100'));
    assert.throws(() => cleanZelle('not an id'));
});

test('accepts only receipts uploaded by the same member', () => {
    assert.strictEqual(isReceiptForMember('reimbursements/m1/receipt-abc', 'm1'), true);
    assert.strictEqual(isReceiptForMember('reimbursements/m2/receipt-abc', 'm1'), false);
    assert.strictEqual(isReceiptForMember('ach/m1/check-abc', 'm1'), false);
});

test('accepts real dates that are not in the future', () => {
    assert.strictEqual(cleanDate('2026-01-31'), '2026-01-31');
    assert.throws(() => cleanDate('2026-02-30'));
    assert.throws(() => cleanDate('31/01/2026'));
    assert.throws(() => cleanDate('2999-01-01'));
});
