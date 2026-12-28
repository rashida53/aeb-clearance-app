const crypto = require('crypto');
const cloudinary = require('cloudinary').v2;
const { imagePrefix } = require('./ach');
const { receiptPrefix } = require('./reimbursement');

// Cloud name is public; the API key/secret are secrets and must come from env
// vars (never committed). Deletion is done here, server-side, so the secret
// never reaches the client bundle.
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dbnbsbmwv',
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

const ACH_IMAGE_TYPE = 'authenticated';
const ACH_IMAGE_LINK_SECONDS = 10 * 60;

function signUpload(publicIdStem) {
    const { cloud_name, api_key, api_secret } = cloudinary.config();
    if (!api_key || !api_secret) {
        throw new Error('Cloudinary API credentials are not configured');
    }
    const params = {
        public_id: `${publicIdStem}-${crypto.randomBytes(12).toString('hex')}`,
        timestamp: Math.floor(Date.now() / 1000),
        type: ACH_IMAGE_TYPE,
    };
    const signature = cloudinary.utils.api_sign_request(params, api_secret);
    return {
        cloudName: cloud_name,
        apiKey: api_key,
        publicId: params.public_id,
        timestamp: params.timestamp,
        type: params.type,
        signature,
    };
}

const signAchUpload = (userId, kind) => signUpload(`${imagePrefix(userId)}${kind}`);
const signReceiptUpload = (memberId) => signUpload(`${receiptPrefix(memberId)}receipt`);

async function verifyAchImage(publicId) {
    const resource = await cloudinary.api.resource(publicId, { type: ACH_IMAGE_TYPE });
    return resource.format;
}

function achImageUrl(image) {
    if (!image || !image.id) return null;
    return cloudinary.utils.private_download_url(image.id, image.format || 'jpg', {
        type: ACH_IMAGE_TYPE,
        expires_at: Math.floor(Date.now() / 1000) + ACH_IMAGE_LINK_SECONDS,
    });
}

function receiptImageUrl(publicId) {
    return cloudinary.url(publicId, {
        type: ACH_IMAGE_TYPE,
        sign_url: true,
        secure: true,
        format: 'jpg',
        transformation: [{ width: 1600, height: 1600, crop: 'limit' }],
    });
}

// Deletes an image from Cloudinary by its public_id. No-ops on empty ids and
// swallows errors so a missing image never blocks the record deletion.
async function destroyImage(publicId) {
    if (!publicId) return;
    for (const type of [ACH_IMAGE_TYPE, 'upload']) {
        try {
            const result = await cloudinary.uploader.destroy(publicId, { type, invalidate: true });
            if (result && result.result === 'ok') return;
        } catch (err) {
            console.error('Cloudinary destroy error:', publicId, type, err.message);
        }
    }
}

module.exports = { cloudinary, destroyImage, signAchUpload, signReceiptUpload, verifyAchImage, achImageUrl, receiptImageUrl, ACH_IMAGE_TYPE };
