import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { GET_CATEGORIES, GET_PAID_REIMBURSEMENTS } from '../gql/queries';
import { formatAmount, formatDate } from '../format';
import ReceiptLink from './ReceiptLink';

export default function PaidRequests() {
    const [umoor, setUmoor] = useState('');
    const { data: categoryData } = useQuery(GET_CATEGORIES);
    const { data, loading, error } = useQuery(GET_PAID_REIMBURSEMENTS, {
        variables: { umoor },
        skip: !umoor,
        fetchPolicy: 'cache-and-network',
    });
    const requests = data?.paidReimbursements || [];

    return (
        <section className="rbSection">
            <h3 className="rbSectionTitle">Paid</h3>
            <label className="rbField">
                <span className="rbFieldLabel">Umoor</span>
                <select value={umoor} onChange={(e) => setUmoor(e.target.value)}>
                    <option value="">Select Umoor</option>
                    {(categoryData?.reimbursementCategories || []).map((c) => (
                        <option key={c.umoor} value={c.umoor}>{c.umoor}</option>
                    ))}
                </select>
            </label>
            {umoor && loading && !data && <p>Loading…</p>}
            {umoor && error && <p className="rbError">{error.message}</p>}
            {umoor && data && requests.length === 0 && <p className="rbEmpty">No paid requests.</p>}
            {umoor && (
                <ul className="rbList">
                    {requests.map((r) => (
                        <li key={r._id} className="rbCard">
                            <div className="rbRow">
                                <div>
                                    <p className="rbRowTitle">{r.memberName}</p>
                                    <p className="rbRowMeta">{r.subcategory} · {formatDate(r.purchaseDate || r.createdAt)}</p>
                                </div>
                                <p className="rbAmount">{formatAmount(r.amount)}</p>
                            </div>
                            <p className="rbDescription">{r.description}</p>
                            {r.paidAt && (
                                <p className="rbRowMeta">Paid {formatDate(r.paidAt)}{r.paidBy && ` by ${r.paidBy}`}</p>
                            )}
                            <div className="rbActions">
                                <ReceiptLink url={r.receiptUrl} verified={r.receiptVerified} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
