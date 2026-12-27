const { clearanceDb } = require('../config/connection');
const { Schema } = require('mongoose');

const payeeSchema = new Schema(
    {
        member: {
            type: Schema.Types.ObjectId,
            ref: 'Member',
            required: true,
            unique: true,
        },
        zelle: {
            type: String,
            required: true,
        },
        zelleName: {
            type: String,
            required: true,
        },
    },
    {
        collection: 'payees',
    }
);

const Payee = clearanceDb.model('Payee', payeeSchema);

module.exports = Payee;
