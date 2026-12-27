import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function ReimbursementFiledPopup() {
    const location = useLocation();
    const navigate = useNavigate();

    if (!location.state?.reimbursementFiled) return null;

    const close = () => navigate(location.pathname, { replace: true, state: null });

    return (
        <div className="modalOverlay" onClick={close}>
            <div className="modalCard" role="dialog" aria-modal="true" aria-labelledby="rbFiledTitle" onClick={(e) => e.stopPropagation()}>
                <h3 id="rbFiledTitle">Reimbursement Request Filed</h3>
                <button type="button" className="btnPrimary" onClick={close} autoFocus>
                    OK
                </button>
            </div>
        </div>
    );
}
