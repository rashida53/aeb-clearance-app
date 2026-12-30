const { clearanceDb } = require('../config/connection');
const { Schema } = require('mongoose');

const reimbursementSchema = new Schema(
    {
        member: {
            type: Schema.Types.ObjectId,
            ref: 'Member',
            required: true,
            index: true,
        },
        memberName: {
            type: String,
            required: true,
        },
        umoor: {
            type: String,
            required: true,
        },
        subcategory: {
            type: String,
            required: true,
        },
        amount: {
            type: Number,
            required: true,
        },
        purchaseDate: {
            type: String,
            required: true,
        },
        description: {
            type: String,
            required: true,
        },
        receipt: {
            type: String,
            required: true,
            unique: true,
        },
        receiptFormat: {
            type: String,
            required: true,
        },
        receiptCheck: {
            type: String,
            enum: ['verified', 'invalid', 'failed'],
        },
        zelle: {
            type: String,
        },
        zelleName: {
            type: String,
        },
        status: {
            type: String,
            enum: ['open', 'paid'],
            default: 'open',
            index: true,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
        paidAt: {
            type: Date,
        },
        paidBy: {
            type: String,
        },
    },
    {
        collection: 'reimbursements',
    }
);

const Reimbursement = clearanceDb.model('Reimbursement', reimbursementSchema);

module.exports = Reimbursement;
