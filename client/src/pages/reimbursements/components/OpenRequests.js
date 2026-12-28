import React, { useState } from 'react';
import { useQuery, useMutation } from '@apollo/client';
import { FaCheckCircle, FaExclamationCircle } from 'react-icons/fa';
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
    const [pending, setPending] = useState(null);
    const { data, loading, error, refetch } = useQuery(GET_OPEN_REIMBURSEMENTS, {
        fetchPolicy: 'cache-and-network',
        pollInterval: 5 * 60 * 1000,
    });
    const [markPaid, { loading: paying }] = useMutation(MARK_REIMBURSEMENT_PAID);
    const [remove, { loading: deleting }] = useMutation(DELETE_REIMBURSEMENT);
    const requests = data?.openReimbursements || [];

    const confirmPending = async () => {
        const { mutate, id } = pending;
        setPending(null);
        setActionError('');
        try {
            await mutate({ variables: { id } });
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
                                        Receipt
                                        {r.receiptVerified ? (
                                            <FaCheckCircle className="rbVerified" role="img" aria-label="Verified" title="Verified" />
                                        ) : (
                                            <FaExclamationCircle className="rbUnverified" role="img" aria-label="Requires manual verification" title="Requires manual verification" />
                                        )}
                                    </a>
                                )}
                                <button
                                    type="button"
                                    className="rbDeleteBtn"
                                    disabled={paying || deleting}
                                    onClick={() => setPending({
                                        mutate: remove,
                                        id: r._id,
                                        title: 'Delete Request',
                                        question: `Permanently delete ${summary}? This removes the receipt too.`,
                                        confirmLabel: 'Delete',
                                        confirmClass: 'achConfirmDeleteBtn',
                                    })}
                                >
                                    Delete
                                </button>
                                <button
                                    type="button"
                                    className="rbPaidBtn"
                                    disabled={paying || deleting}
                                    onClick={() => setPending({
                                        mutate: markPaid,
                                        id: r._id,
                                        title: 'Mark Paid',
                                        question: `Mark ${summary} as paid?`,
                                        confirmLabel: 'Mark paid',
                                        confirmClass: 'wjBtnPrimary',
                                    })}
                                >
                                    Mark paid
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {pending && (
                <div className="modalOverlay" onClick={() => setPending(null)}>
                    <div className="modalCard" role="dialog" aria-modal="true" aria-labelledby="rbConfirmTitle" onClick={(e) => e.stopPropagation()}>
                        <h3 id="rbConfirmTitle">{pending.title}</h3>
                        <p className="achConfirmText">{pending.question}</p>
                        <div className="achConfirmActions">
                            <button type="button" className="wjBtnSecondary" onClick={() => setPending(null)} autoFocus>
                                Cancel
                            </button>
                            <button type="button" className={pending.confirmClass} onClick={confirmPending}>
                                {pending.confirmLabel}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
