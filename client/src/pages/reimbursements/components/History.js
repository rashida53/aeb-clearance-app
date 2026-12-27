import React from 'react';
import { useQuery } from '@apollo/client';
import { GET_MY_REIMBURSEMENTS } from '../gql/queries';
import { formatAmount, formatDate } from '../format';

export default function History() {
    const { data, loading, error } = useQuery(GET_MY_REIMBURSEMENTS, { fetchPolicy: 'cache-and-network' });
    const requests = data?.myReimbursements || [];

    return (
        <section className="rbSection">
            <h3 className="rbSectionTitle">History</h3>
            {loading && !data && <p>Loading…</p>}
            {error && <p className="rbError">{error.message}</p>}
            {data && requests.length === 0 && <p className="rbEmpty">No requests.</p>}
            <ul className="rbList">
                {requests.map((r) => (
                    <li key={r._id} className="rbRow">
                        <div>
                            <p className="rbRowTitle">{r.umoor} · {r.subcategory}</p>
                            <p className="rbRowMeta">{formatDate(r.purchaseDate || r.createdAt)} — {r.description}</p>
                        </div>
                        <p className="rbAmount">{formatAmount(r.amount)}</p>
                    </li>
                ))}
            </ul>
        </section>
    );
}
