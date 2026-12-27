import { gql } from '@apollo/client';

export const REIMBURSEMENT_UPLOAD_TICKET = gql`
    mutation reimbursementUploadTicket {
        reimbursementUploadTicket {
            cloudName
            apiKey
            publicId
            timestamp
            type
            signature
        }
    }
`;

export const SUBMIT_REIMBURSEMENT = gql`
    mutation submitReimbursement($umoor: String!, $subcategory: String!, $amount: Float!, $purchaseDate: String!, $description: String!, $receipt: String!, $zelle: String!, $zelleName: String!) {
        submitReimbursement(umoor: $umoor, subcategory: $subcategory, amount: $amount, purchaseDate: $purchaseDate, description: $description, receipt: $receipt, zelle: $zelle, zelleName: $zelleName) {
            _id
        }
    }
`;

export const MARK_REIMBURSEMENT_PAID = gql`
    mutation markReimbursementPaid($id: ID!) {
        markReimbursementPaid(id: $id)
    }
`;

export const DELETE_REIMBURSEMENT = gql`
    mutation deleteReimbursement($id: ID!) {
        deleteReimbursement(id: $id)
    }
`;
