import React from 'react';
import { FaCheckCircle, FaExclamationCircle } from 'react-icons/fa';

export default function ReceiptLink({ url, verified }) {
    if (!url) return null;
    return (
        <a className="rbReceiptLink" href={url} target="_blank" rel="noopener noreferrer">
            Receipt
            {verified ? (
                <FaCheckCircle className="rbVerified" role="img" aria-label="Verified" title="Verified" />
            ) : (
                <FaExclamationCircle className="rbUnverified" role="img" aria-label="Requires manual verification" title="Requires manual verification" />
            )}
        </a>
    );
}
