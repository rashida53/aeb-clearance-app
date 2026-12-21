const { AuthenticationError, ForbiddenError, UserInputError } = require('apollo-server-express');
const { encrypt, decrypt } = require('./encryption');

const ACH_ADMIN_ROLES = ['LETTER_ADMIN'];
const CHECKIN_ROLES = ['MAALIYA_VOLUNTEER', 'LETTER_ADMIN'];

const IMAGE_KINDS = ['check', 'signature'];

function requireUser(context) {
    if (!context.user) {
        throw new AuthenticationError('You must be logged in');
    }
    return context.user;
}

function hasRole(context, roles) {
    const userRoles = (context.user && context.user.roles) || [];
    return roles.some((role) => userRoles.includes(role));
}

function requireRole(context, roles) {
    requireUser(context);
    if (!hasRole(context, roles)) {
        throw new ForbiddenError('You do not have access to this information');
    }
    return context.user;
}

const isAchAdmin = (context) => hasRole(context, ACH_ADMIN_ROLES);

const fieldContext = (userId, field) => `ach:${String(userId)}:${field}`;

const digitsOnly = (value) => String(value).replace(/[\s-]/g, '');

function validRoutingNumber(routing) {
    if (!/^\d{9}$/.test(routing)) return false;
    const d = routing.split('').map(Number);
    const sum = 3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8]);
    return sum % 10 === 0;
}

function cleanAccountNumber(value) {
    const account = digitsOnly(value);
    if (!/^\d{4,17}$/.test(account)) {
        throw new UserInputError('Account number must be 4 to 17 digits');
    }
    return account;
}

function cleanRoutingNumber(value) {
    const routing = digitsOnly(value);
    if (!validRoutingNumber(routing)) {
        throw new UserInputError('Routing number is not valid');
    }
    return routing;
}

const encryptAccount = (userId, value) => encrypt(cleanAccountNumber(value), fieldContext(userId, 'accountNumber'));
const encryptRouting = (userId, value) => encrypt(cleanRoutingNumber(value), fieldContext(userId, 'routingNumber'));

function decryptNumbers(record) {
    const userId = record.user;
    return {
        accountNumber: decrypt(record.accountNumber, fieldContext(userId, 'accountNumber')),
        routingNumber: decrypt(record.routingNumber, fieldContext(userId, 'routingNumber')),
    };
}

const last4 = (value) => (value ? value.slice(-4) : null);

function toACHInfo(record, user, { canViewImages = false } = {}) {
    if (!record) return null;
    let numbers = { accountNumber: null, routingNumber: null };
    try {
        numbers = decryptNumbers(record);
    } catch (err) {
        console.error('ACH decrypt failed for record', String(record._id), err.message);
    }
    return {
        _id: record._id,
        user,
        accountLast4: last4(numbers.accountNumber),
        routingLast4: last4(numbers.routingNumber),
        authorized: record.authorized,
        hasCheck: !!record.check,
        hasSignature: !!record.signature,
        _image: canViewImages
            ? {
                check: record.check ? { id: record.check, format: record.checkFormat } : null,
                signature: record.signature ? { id: record.signature, format: record.signatureFormat } : null,
            }
            : null,
    };
}

const imagePrefix = (userId) => `ach/${String(userId)}/`;

const isImageForUser = (publicId, userId, kind) =>
    typeof publicId === 'string' && publicId.startsWith(`${imagePrefix(userId)}${kind}-`);

module.exports = {
    ACH_ADMIN_ROLES,
    CHECKIN_ROLES,
    IMAGE_KINDS,
    requireUser,
    requireRole,
    hasRole,
    isAchAdmin,
    fieldContext,
    validRoutingNumber,
    cleanAccountNumber,
    cleanRoutingNumber,
    encryptAccount,
    encryptRouting,
    decryptNumbers,
    toACHInfo,
    imagePrefix,
    isImageForUser,
};
