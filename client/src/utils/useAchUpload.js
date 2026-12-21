import { useMutation } from '@apollo/client';
import { ACH_UPLOAD_TICKET } from '../pages/wajebaat/gql/mutations';
import { uploadAchImage } from './cloudinary';

export default function useAchUpload(userId) {
    const [getTicket] = useMutation(ACH_UPLOAD_TICKET);

    return async (kind, file) => {
        const { data } = await getTicket({ variables: { kind, userId: userId || null } });
        return uploadAchImage(file, data.achUploadTicket);
    };
}
