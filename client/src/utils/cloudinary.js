import axios from 'axios';

export async function uploadAchImage(file, ticket) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', ticket.apiKey);
    formData.append('timestamp', ticket.timestamp);
    formData.append('public_id', ticket.publicId);
    formData.append('type', ticket.type);
    formData.append('signature', ticket.signature);

    const { data } = await axios.post(
        `https://api.cloudinary.com/v1_1/${ticket.cloudName}/image/upload`,
        formData
    );

    if (!data || data.public_id !== ticket.publicId) {
        throw new Error('Cloudinary upload failed');
    }
    return data.public_id;
}
