const { test } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

process.env.ACH_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
process.env.ACH_ENCRYPTION_KEY_ID = 'k1';
process.env.ENCRYPTION_KEY = 'legacy-test-key';

const { encrypt, decrypt, isCurrent } = require('../utils/encryption');
const {
    validRoutingNumber,
    cleanAccountNumber,
    cleanRoutingNumber,
    toACHInfo,
    isImageForUser,
    requireRole,
    ACH_ADMIN_ROLES,
    CHECKIN_ROLES,
    fieldContext,
} = require('../utils/ach');

const legacyEncrypt = (text) => {
    const key = crypto.scryptSync(process.env.ENCRYPTION_KEY, 'salt', 32);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    return iv.toString('hex') + ':' + cipher.update(text, 'utf8', 'hex') + cipher.final('hex');
};

test('v2 values round-trip and are marked current', () => {
    const value = encrypt('123456789', 'ach:u1:accountNumber');
    assert.match(value, /^v2:k1:/);
    assert.ok(isCurrent(value));
    assert.strictEqual(decrypt(value, 'ach:u1:accountNumber'), '123456789');
});

test('the same plaintext encrypts differently each time', () => {
    assert.notStrictEqual(encrypt('123456789', 'ctx'), encrypt('123456789', 'ctx'));
});

test('a value moved to another user or field fails to decrypt', () => {
    const value = encrypt('123456789', 'ach:u1:accountNumber');
    assert.throws(() => decrypt(value, 'ach:u2:accountNumber'));
    assert.throws(() => decrypt(value, 'ach:u1:routingNumber'));
});

test('a tampered value fails to decrypt', () => {
    const parts = encrypt('123456789', 'ctx').split(':');
    const ct = Buffer.from(parts[4], 'base64');
    ct[0] ^= 1;
    parts[4] = ct.toString('base64');
    assert.throws(() => decrypt(parts.join(':'), 'ctx'));
});

test('legacy CBC values still decrypt and are not current', () => {
    const value = legacyEncrypt('987654321');
    assert.strictEqual(decrypt(value, 'any'), '987654321');
    assert.ok(!isCurrent(value));
});

test('a value under the previous key decrypts after rotation', () => {
    const oldKey = process.env.ACH_ENCRYPTION_KEY;
    const value = encrypt('111122223333', 'ctx');
    process.env.ACH_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
    process.env.ACH_ENCRYPTION_KEY_ID = 'k2';
    process.env.ACH_ENCRYPTION_KEY_PREVIOUS = oldKey;
    process.env.ACH_ENCRYPTION_KEY_PREVIOUS_ID = 'k1';
    try {
        assert.strictEqual(decrypt(value, 'ctx'), '111122223333');
        assert.ok(!isCurrent(value));
    } finally {
        process.env.ACH_ENCRYPTION_KEY = oldKey;
        process.env.ACH_ENCRYPTION_KEY_ID = 'k1';
        delete process.env.ACH_ENCRYPTION_KEY_PREVIOUS;
        delete process.env.ACH_ENCRYPTION_KEY_PREVIOUS_ID;
    }
});

test('a key that is not 32 bytes is refused', () => {
    const oldKey = process.env.ACH_ENCRYPTION_KEY;
    process.env.ACH_ENCRYPTION_KEY = Buffer.from('short').toString('base64');
    try {
        assert.throws(() => encrypt('1', 'ctx'), /32 random bytes/);
    } finally {
        process.env.ACH_ENCRYPTION_KEY = oldKey;
    }
});

test('routing numbers are checked with the ABA checksum', () => {
    assert.ok(validRoutingNumber('011000015'));
    assert.ok(validRoutingNumber('121000358'));
    assert.ok(!validRoutingNumber('011000016'));
    assert.ok(!validRoutingNumber('12345678'));
    assert.strictEqual(cleanRoutingNumber('0110-000 15'), '011000015');
    assert.throws(() => cleanRoutingNumber('123456789'));
});

test('account numbers must be 4 to 17 digits', () => {
    assert.strictEqual(cleanAccountNumber('1234 5678'), '12345678');
    assert.throws(() => cleanAccountNumber('123'));
    assert.throws(() => cleanAccountNumber('123456789012345678'));
    assert.throws(() => cleanAccountNumber('12ab5678'));
});

test('toACHInfo returns only the last 4 digits and hides images unless allowed', () => {
    const record = {
        _id: 'a1',
        user: 'u1',
        accountNumber: encrypt('12345678', fieldContext('u1', 'accountNumber')),
        routingNumber: encrypt('011000015', fieldContext('u1', 'routingNumber')),
        authorized: true,
        check: 'ach/u1/check-abc',
        signature: null,
    };
    const masked = toACHInfo(record, null);
    assert.strictEqual(masked.accountLast4, '5678');
    assert.strictEqual(masked.routingLast4, '0015');
    assert.strictEqual(masked.hasCheck, true);
    assert.strictEqual(masked.hasSignature, false);
    assert.strictEqual(masked._image, null);
    assert.ok(!('accountNumber' in masked));

    const withImages = toACHInfo(record, null, { canViewImages: true });
    assert.deepStrictEqual(withImages._image.check, { id: 'ach/u1/check-abc', format: undefined });
});

test('images are only accepted from the family\'s own folder and kind', () => {
    assert.ok(isImageForUser('ach/u1/check-abc', 'u1', 'check'));
    assert.ok(!isImageForUser('ach/u2/check-abc', 'u1', 'check'));
    assert.ok(!isImageForUser('ach/u1/signature-abc', 'u1', 'check'));
    assert.ok(!isImageForUser('random-public-id', 'u1', 'check'));
});

test('requireRole lets admins and volunteers through and blocks others', () => {
    const ctx = (roles) => ({ user: { roles } });
    assert.doesNotThrow(() => requireRole(ctx(['LETTER_ADMIN']), ACH_ADMIN_ROLES));
    assert.throws(() => requireRole(ctx(['MAALIYA_VOLUNTEER']), ACH_ADMIN_ROLES));
    assert.doesNotThrow(() => requireRole(ctx(['MAALIYA_VOLUNTEER']), CHECKIN_ROLES));
    assert.throws(() => requireRole(ctx([]), CHECKIN_ROLES));
    assert.throws(() => requireRole({}, CHECKIN_ROLES));
});
