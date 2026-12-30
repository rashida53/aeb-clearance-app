const { UserInputError } = require('apollo-server-express');
const { Reimbursement, Payee, Member } = require('../models');
const { requireUser, requireRole } = require('../utils/ach');
const { encrypt, decrypt } = require('../utils/encryption');
const { destroyImage, signReceiptUpload, verifyAchImage, achImageUrl } = require('../utils/cloudinary');
const {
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
    isReceiptForMember,
    zelleContext,
} = require('../utils/reimbursement');
const { sendReimbursementEmail } = require('../utils/reimbursementEmail');
const { checkReceipt } = require('../utils/receiptCheck');

async function verifyReceipt(request) {
    try {
        request.receiptCheck = await checkReceipt(request);
    } catch (err) {
        console.error('Receipt check failed for request', String(request._id), err.message);
        request.receiptCheck = 'failed';
    }
    try {
        await Reimbursement.updateOne({ _id: request._id }, { $set: { receiptCheck: request.receiptCheck } });
    } catch (err) {
        console.error('Receipt check save failed for request', String(request._id), err.message);
    }
}

async function notifyReimbursement(request, memberId) {
    await verifyReceipt(request);
    try {
        const member = await Member.findById(memberId);
        await sendReimbursementEmail(request, member && member.email);
    } catch (err) {
        console.error('Reimbursement email failed for request', String(request._id), err.message);
    }
}

function readZelle(record) {
    try {
        return decrypt(record.zelle, zelleContext(record.member));
    } catch (err) {
        console.error('Zelle decrypt failed for record', String(record._id), err.message);
        return null;
    }
}

async function preserveZelle(memberId) {
    const previous = await Payee.findOne({ member: memberId });
    if (!previous) return;
    await Reimbursement.updateMany(
        { member: memberId, zelle: { $exists: false } },
        { $set: { zelle: previous.zelle, zelleName: previous.zelleName } },
    );
}

async function readReceiptFormat(publicId) {
    let format;
    try {
        format = await verifyAchImage(publicId);
    } catch (err) {
        console.error('Receipt verify failed:', publicId, err.message);
        throw new UserInputError('The receipt could not be found. Please upload it again.');
    }
    if (!RECEIPT_FORMATS.includes(format)) {
        await destroyImage(publicId);
        throw new UserInputError('The receipt must be a photo or image');
    }
    return format;
}

module.exports = {
    Reimbursement: {
        createdAt: (parent) => parent.createdAt.toISOString(),
    },

    Query: {
        reimbursementCategories: (parent, args, context) => {
            requireUser(context);
            return CATEGORIES;
        },

        myPayee: async (parent, args, context) => {
            const { memberId } = requireUser(context);
            const payee = await Payee.findOne({ member: memberId });
            if (!payee) return null;
            return { zelle: readZelle(payee), zelleName: payee.zelleName };
        },

        myReimbursements: async (parent, args, context) => {
            const { memberId } = requireUser(context);
            return Reimbursement.find({ member: memberId }).sort({ createdAt: -1 });
        },

        openReimbursements: async (parent, args, context) => {
            requireRole(context, REIMBURSEMENT_ADMIN_ROLES);

            const requests = await Reimbursement.find({ status: 'open' }).sort({ createdAt: 1 });
            const payees = await Payee.find({ member: { $in: requests.map((r) => r.member) } });
            const payeeByMember = new Map(payees.map((p) => [String(p.member), p]));

            return requests.map((r) => {
                const payee = r.zelle ? r : payeeByMember.get(String(r.member));
                return {
                    _id: r._id,
                    memberName: r.memberName,
                    umoor: r.umoor,
                    subcategory: r.subcategory,
                    amount: r.amount,
                    purchaseDate: r.purchaseDate,
                    description: r.description,
                    createdAt: r.createdAt.toISOString(),
                    receiptUrl: achImageUrl({ id: r.receipt, format: r.receiptFormat }),
                    receiptVerified: r.receiptCheck === 'verified',
                    zelle: payee ? readZelle(payee) : null,
                    zelleName: payee ? payee.zelleName : null,
                };
            });
        },

        paidReimbursements: async (parent, { umoor }, context) => {
            requireRole(context, REIMBURSEMENT_ADMIN_ROLES);

            const requests = await Reimbursement.find({ status: 'paid', umoor: String(umoor) }).sort({ paidAt: -1 });
            return requests.map((r) => ({
                _id: r._id,
                memberName: r.memberName,
                subcategory: r.subcategory,
                amount: r.amount,
                purchaseDate: r.purchaseDate,
                description: r.description,
                createdAt: r.createdAt.toISOString(),
                paidAt: r.paidAt ? r.paidAt.toISOString() : null,
                paidBy: r.paidBy,
                receiptUrl: achImageUrl({ id: r.receipt, format: r.receiptFormat }),
                receiptVerified: r.receiptCheck === 'verified',
            }));
        },
    },

    Mutation: {
        reimbursementUploadTicket: (parent, args, context) => {
            const { memberId } = requireUser(context);
            return signReceiptUpload(memberId);
        },

        submitReimbursement: async (parent, args, context) => {
            const { memberId, memberFullName } = requireUser(context);

            const category = cleanCategory(args.umoor, args.subcategory);
            const amount = cleanAmount(args.amount);
            const purchaseDate = cleanDate(args.purchaseDate);
            const description = cleanText(args.description, 'Description', MAX_DESCRIPTION_LENGTH);
            const zelleName = cleanText(args.zelleName, 'Name on the Zelle account', MAX_NAME_LENGTH);
            const zelle = encrypt(cleanZelle(args.zelle), zelleContext(memberId));

            if (!isReceiptForMember(args.receipt, memberId)) {
                throw new UserInputError('That receipt was not uploaded by you');
            }
            const receiptFormat = await readReceiptFormat(args.receipt);

            await preserveZelle(memberId);
            await Payee.findOneAndUpdate(
                { member: memberId },
                { $set: { zelle, zelleName } },
                { upsert: true },
            );

            const request = await Reimbursement.create({
                member: memberId,
                memberName: memberFullName,
                ...category,
                amount,
                purchaseDate,
                description,
                receipt: args.receipt,
                receiptFormat,
                zelle,
                zelleName,
            });

            notifyReimbursement(request, memberId);
            return request;
        },

        markReimbursementPaid: async (parent, { id }, context) => {
            const { memberFullName } = requireRole(context, REIMBURSEMENT_ADMIN_ROLES);

            const updated = await Reimbursement.findOneAndUpdate(
                { _id: id, status: 'open' },
                { $set: { status: 'paid', paidAt: new Date(), paidBy: memberFullName } },
            );
            if (!updated) {
                throw new UserInputError('This request was already paid or deleted');
            }
            return true;
        },

        deleteReimbursement: async (parent, { id }, context) => {
            requireRole(context, REIMBURSEMENT_ADMIN_ROLES);

            const removed = await Reimbursement.findOneAndDelete({ _id: id, status: 'open' });
            if (!removed) {
                throw new UserInputError('This request was already paid or deleted');
            }
            await destroyImage(removed.receipt);
            return true;
        },
    },
};
