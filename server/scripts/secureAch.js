require('dotenv').config();
const crypto = require('crypto');
const { clearanceDb } = require('../config/connection');
const ACH = require('../models/ACH');
const { encrypt, decrypt, isCurrent } = require('../utils/encryption');
const { cloudinary, ACH_IMAGE_TYPE } = require('../utils/cloudinary');
const { IMAGE_KINDS, fieldContext, imagePrefix, isImageForUser } = require('../utils/ach');

const apply = process.argv.includes('--apply');
const NUMBER_FIELDS = ['accountNumber', 'routingNumber'];

async function secureNumbers(record, counts) {
    const updates = {};
    for (const field of NUMBER_FIELDS) {
        const value = record[field];
        if (!value || isCurrent(value)) continue;
        const context = fieldContext(record.user, field);
        updates[field] = encrypt(decrypt(value, context), context);
    }
    if (Object.keys(updates).length === 0) return;
    counts.numbers += 1;
    if (apply) await ACH.updateOne({ _id: record._id }, { $set: updates });
}

async function secureImage(record, kind, counts) {
    const publicId = record[kind];
    if (!publicId) return;
    const formatField = `${kind}Format`;

    if (isImageForUser(publicId, record.user, kind) && record[formatField]) return;

    if (isImageForUser(publicId, record.user, kind)) {
        counts.images += 1;
        if (!apply) return;
        const resource = await cloudinary.api.resource(publicId, { type: ACH_IMAGE_TYPE });
        await ACH.updateOne({ _id: record._id }, { $set: { [formatField]: resource.format } });
        return;
    }

    const newId = `${imagePrefix(record.user)}${kind}-${crypto.randomBytes(12).toString('hex')}`;
    counts.images += 1;
    console.log(`  ${kind}: ${publicId} -> ${newId} (${ACH_IMAGE_TYPE})`);
    if (!apply) return;

    const result = await cloudinary.uploader.rename(publicId, newId, {
        type: 'upload',
        to_type: ACH_IMAGE_TYPE,
        invalidate: true,
        overwrite: false,
    });
    await ACH.updateOne({ _id: record._id }, { $set: { [kind]: newId, [formatField]: result.format } });
}

const run = async () => {
    const records = await ACH.find({});
    const counts = { numbers: 0, images: 0, failed: 0 };
    console.log(`ACH records: ${records.length}`);

    for (const record of records) {
        try {
            await secureNumbers(record, counts);
        } catch (err) {
            counts.failed += 1;
            console.error(`Record ${record._id}: numbers failed: ${err.message}`);
        }
        for (const kind of IMAGE_KINDS) {
            try {
                await secureImage(record, kind, counts);
            } catch (err) {
                counts.failed += 1;
                console.error(`Record ${record._id}: ${kind} failed: ${err.message || JSON.stringify(err)}`);
            }
        }
    }

    const verb = apply ? 'Updated' : 'Would update';
    console.log(`${verb} numbers on ${counts.numbers} record(s) and ${counts.images} image(s); ${counts.failed} failure(s).`);
    if (!apply) console.log('Dry run. Re-run with --apply to make the changes.');
    await clearanceDb.close();
    if (counts.failed > 0) process.exitCode = 1;
};

clearanceDb.asPromise().then(run).catch((err) => { console.error(err); process.exit(1); });
