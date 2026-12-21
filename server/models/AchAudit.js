const { clearanceDb } = require('../config/connection');
const { Schema } = require('mongoose');

const achAuditSchema = new Schema(
    {
        action: {
            type: String,
            required: true,
        },
        actorMemberId: {
            type: String,
        },
        actorName: {
            type: String,
        },
        targetUser: {
            type: Schema.Types.ObjectId,
            ref: 'User',
        },
        achId: {
            type: Schema.Types.ObjectId,
        },
        at: {
            type: Date,
            default: Date.now,
        },
    },
    {
        collection: 'ach_audit',
    }
);

const AchAudit = clearanceDb.model('AchAudit', achAuditSchema);

module.exports = AchAudit;
