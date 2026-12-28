import { gql } from '@apollo/client';

export const GET_CATEGORIES = gql`
    query reimbursementCategories {
        reimbursementCategories {
            umoor
            subcategories
        }
    }
`;

export const GET_MY_PAYEE = gql`
    query myPayee {
        myPayee {
            zelle
            zelleName
        }
    }
`;

export const GET_MY_REIMBURSEMENTS = gql`
    query myReimbursements {
        myReimbursements {
            _id
            umoor
            subcategory
            amount
            purchaseDate
            description
            createdAt
        }
    }
`;

export const GET_OPEN_REIMBURSEMENTS = gql`
    query openReimbursements {
        openReimbursements {
            _id
            memberName
            umoor
            subcategory
            amount
            purchaseDate
            description
            createdAt
            receiptUrl
            receiptVerified
            zelle
            zelleName
        }
    }
`;

export const GET_PAID_REIMBURSEMENTS = gql`
    query paidReimbursements($umoor: String!) {
        paidReimbursements(umoor: $umoor) {
            _id
            memberName
            subcategory
            amount
            purchaseDate
            description
            createdAt
            paidAt
            paidBy
            receiptUrl
            receiptVerified
        }
    }
`;
