const { UserInputError } = require('apollo-server-express');

const REIMBURSEMENT_ADMIN_ROLES = ['LETTER_ADMIN'];

const CATEGORIES = [
    { umoor: 'Deeniyah', subcategories: ['Tazeen', 'Majlis Tanzeem', 'Zakireen', 'Daeratul Aqeeq', 'Taaruf'] },
    { umoor: 'Taalimiyah', subcategories: ['Madrasah', 'RQA', 'Khidmatguzar'] },
    { umoor: 'FMB', subcategories: ['Thaali', 'Niyaaz'] },
    { umoor: 'Dakhiliyah', subcategories: ['Hardware', 'Software', 'Network'] },
    { umoor: 'Kharejiyah', subcategories: ['Event', 'Gifts'] },
    { umoor: 'Iqtesadiyah', subcategories: ['Tijarat Rabeha'] },
    { umoor: 'Marafiq Burhaniyah', subcategories: ['Event', 'Donation'] },
    { umoor: 'Sehat', subcategories: ['Nazafat', 'Sports', 'Clinic'] },
    { umoor: 'Amlaak', subcategories: ['Maintenance', 'Property', 'Utilities'] },
    { umoor: 'Mawarid Bashariyah', subcategories: ['Event'] },
    { umoor: 'Maaliyah', subcategories: ['Labor', 'Stationery'] },
    { umoor: 'Qaza', subcategories: ['Event'] },
];

const RECEIPT_FORMATS = ['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif'];

const MAX_DESCRIPTION_LENGTH = 500;
const MAX_NAME_LENGTH = 100;

function cleanCategory(umoor, subcategory) {
    const category = CATEGORIES.find((c) => c.umoor === umoor);
    if (!category || !category.subcategories.includes(subcategory)) {
        throw new UserInputError('Choose an umoor and a subcategory');
    }
    return { umoor, subcategory };
}

function cleanAmount(value) {
    const cents = Math.round(Number(value) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
        throw new UserInputError('Amount must be greater than zero');
    }
    return cents / 100;
}

function cleanDate(value) {
    const date = new Date(`${value}T00:00:00Z`);
    const isRealDate = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
    if (!isRealDate || date.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
        throw new UserInputError('Choose a valid date that is not in the future');
    }
    return value;
}

function cleanText(value, label, maxLength) {
    const text = String(value || '').trim();
    if (!text) {
        throw new UserInputError(`${label} is required`);
    }
    if (text.length > maxLength) {
        throw new UserInputError(`${label} must be ${maxLength} characters or fewer`);
    }
    return text;
}

function cleanZelle(value) {
    const text = String(value || '').trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
        return text.toLowerCase();
    }
    const digits = text.replace(/[\s().+-]/g, '').replace(/^1(?=\d{10}$)/, '');
    if (/^\d{10}$/.test(digits)) {
        return digits;
    }
    throw new UserInputError('Zelle must be an email address or a 10-digit US mobile number');
}

const receiptPrefix = (memberId) => `reimbursements/${String(memberId)}/`;

const isReceiptForMember = (publicId, memberId) =>
    typeof publicId === 'string' && publicId.startsWith(`${receiptPrefix(memberId)}receipt-`);

const zelleContext = (memberId) => `payee:${String(memberId)}:zelle`;

module.exports = {
    REIMBURSEMENT_ADMIN_ROLES,
    CATEGORIES,
    RECEIPT_FORMATS,
    MAX_DESCRIPTION_LENGTH,
    MAX_NAME_LENGTH,
    cleanCategory,
    cleanAmount,
    cleanDate,
    cleanText,
    cleanZelle,
    receiptPrefix,
    isReceiptForMember,
    zelleContext,
};
