const crypto = require('crypto');

const V2 = 'v2';
const GCM = 'aes-256-gcm';
const GCM_IV_LENGTH = 12;

const LEGACY_ALGORITHM = 'aes-256-cbc';

function parseKey(raw, name) {
    const key = Buffer.from(raw, 'base64');
    if (key.length !== 32) {
        throw new Error(`${name} must be 32 random bytes, base64-encoded`);
    }
    return key;
}

function keyring() {
    const raw = process.env.ACH_ENCRYPTION_KEY;
    if (!raw) {
        throw new Error('ACH_ENCRYPTION_KEY environment variable is not set');
    }
    const current = { id: process.env.ACH_ENCRYPTION_KEY_ID || 'k1', key: parseKey(raw, 'ACH_ENCRYPTION_KEY') };
    const keys = { [current.id]: current.key };

    const previousRaw = process.env.ACH_ENCRYPTION_KEY_PREVIOUS;
    if (previousRaw) {
        const previousId = process.env.ACH_ENCRYPTION_KEY_PREVIOUS_ID;
        if (!previousId || previousId === current.id) {
            throw new Error('ACH_ENCRYPTION_KEY_PREVIOUS_ID must be set and differ from ACH_ENCRYPTION_KEY_ID');
        }
        keys[previousId] = parseKey(previousRaw, 'ACH_ENCRYPTION_KEY_PREVIOUS');
    }
    return { current, keys };
}

function legacyKey() {
    const key = process.env.ENCRYPTION_KEY;
    if (!key) {
        throw new Error('ENCRYPTION_KEY environment variable is not set (needed to read legacy values)');
    }
    return crypto.scryptSync(key, 'salt', 32);
}

function requireContext(context) {
    if (!context || typeof context !== 'string') {
        throw new Error('An encryption context is required');
    }
}

function encrypt(text, context) {
    requireContext(context);
    const { current } = keyring();
    const iv = crypto.randomBytes(GCM_IV_LENGTH);
    const cipher = crypto.createCipheriv(GCM, current.key, iv);
    cipher.setAAD(Buffer.from(context, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [V2, current.id, iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(':');
}

function decryptV2(value, context) {
    const [, keyId, ivB64, tagB64, ctB64] = value.split(':');
    const key = keyring().keys[keyId];
    if (!key) {
        throw new Error(`No key configured for key id "${keyId}"`);
    }
    const decipher = crypto.createDecipheriv(GCM, key, Buffer.from(ivB64, 'base64'));
    decipher.setAAD(Buffer.from(context, 'utf8'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString('utf8');
}

function decryptLegacy(value) {
    const [ivHex, encrypted] = value.split(':');
    const decipher = crypto.createDecipheriv(LEGACY_ALGORITHM, legacyKey(), Buffer.from(ivHex, 'hex'));
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

function decrypt(value, context) {
    if (!value) return null;
    requireContext(context);
    if (value.startsWith(`${V2}:`)) {
        return decryptV2(value, context);
    }
    return decryptLegacy(value);
}

function isCurrent(value) {
    return !!value && value.startsWith(`${V2}:${keyring().current.id}:`);
}

module.exports = { encrypt, decrypt, isCurrent };
