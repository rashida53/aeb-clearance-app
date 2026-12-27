import React, { useState } from 'react';
import { useQuery, useMutation } from '@apollo/client';
import { GET_OPEN_REIMBURSEMENTS } from '../gql/queries';
import { MARK_REIMBURSEMENT_PAID, DELETE_REIMBURSEMENT } from '../gql/mutations';
import { formatAmount, formatDate } from '../format';

function CopyValue({ label, value, copyValue }) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        await navigator.clipboard.writeText(copyValue ?? value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <div className="rbCopyRow">
            <span className="rbCopyLabel">{label}</span>
            <span className="rbCopyValue">{value || '—'}</span>
            {value && (
                <button type="button" className="rbCopyBtn" onClick={copy}>
                    {copied ? 'Copied' : 'Copy'}
                </button>
            )}
        </div>
    );
}

export default function OpenRequests() {
    const [actionError, setActionError] = useState('');
    const { data, loading, error, refetch } = useQuery(GET_OPEN_REIMBURSEMENTS, {
        fetchPolicy: 'cache-and-network',
        pollInterval: 5 * 60 * 1000,
    });
    const [markPaid, { loading: paying }] = useMutation(MARK_REIMBURSEMENT_PAID);
    const [remove, { loading: deleting }] = useMutation(DELETE_REIMBURSEMENT);
    const requests = data?.openReimbursements || [];

    const run = async (mutate, request, question) => {
        if (!window.confirm(question)) return;
        setActionError('');
        try {
            await mutate({ variables: { id: request._id } });
        } catch (err) {
            setActionError(err.message);
        }
        await refetch();
    };

    return (
        <section className="rbSection">
            <h3 className="rbSectionTitle">Open Requests{requests.length > 0 && ` (${requests.length})`}</h3>
            {loading && !data && <p>Loading…</p>}
            {error && <p className="rbError">{error.message}</p>}
            {actionError && <p className="rbError" role="alert">{actionError}</p>}
            {data && requests.length === 0 && <p className="rbEmpty">Nothing pending.</p>}
            <ul className="rbList">
                {requests.map((r) => {
                    const summary = `${formatAmount(r.amount)} for ${r.memberName}`;
                    return (
                        <li key={r._id} className="rbCard">
                            <div className="rbRow">
                                <div>
                                    <p className="rbRowTitle">{r.memberName}</p>
                                    <p className="rbRowMeta">{r.umoor} · {r.subcategory} · {formatDate(r.purchaseDate || r.createdAt)}</p>
                                </div>
                                <p className="rbAmount">{formatAmount(r.amount)}</p>
                            </div>
                            <p className="rbDescription">{r.description}</p>
                            <CopyValue label="Zelle" value={r.zelle} />
                            <CopyValue label="Name" value={r.zelleName} />
                            <CopyValue label="Amount" value={formatAmount(r.amount)} copyValue={r.amount.toFixed(2)} />
                            <div className="rbActions">
                                {r.receiptUrl && (
                                    <a className="rbReceiptLink" href={r.receiptUrl} target="_blank" rel="noopener noreferrer">
                                        View receipt
                                    </a>
                                )}
                                <button
                                    type="button"
                                    className="rbDeleteBtn"
                                    disabled={paying || deleting}
                                    onClick={() => run(remove, r, `Permanently delete ${summary}? This removes the receipt too.`)}
                                >
                                    Delete
                                </button>
                                <button
                                    type="button"
                                    className="rbPaidBtn"
                                    disabled={paying || deleting}
                                    onClick={() => run(markPaid, r, `Mark ${summary} as paid?`)}
                                >
                                    Mark paid
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
