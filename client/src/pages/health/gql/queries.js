import { gql } from '@apollo/client';

export const GET_HEALTH_STATS = gql`
    query getHealthStats {
        getHealthStats {
            years {
                year
                pledged
                pending
                spent
                monthlySpend {
                    month
                    amount
                }
            }
        }
    }
`;
