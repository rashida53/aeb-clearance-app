import React from 'react';
import Nav from '../../components/Nav';
import Auth from '../../utils/auth';
import NewRequest from './components/NewRequest';
import History from './components/History';
import OpenRequests from './components/OpenRequests';
import PaidRequests from './components/PaidRequests';
import './Reimbursements.css';

export default function Reimbursements() {
    return (
        <>
            <Nav />
            <div className="pageContainer rbPage">
                <h1>Reimbursements</h1>
                <NewRequest />
                <History />
                {Auth.isLetterAdmin() && <OpenRequests />}
                {Auth.isLetterAdmin() && <PaidRequests />}
            </div>
        </>
    );
}
