import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import Auth from '../utils/auth';
import { GET_ME } from '../pages/user/gql/queries';
import Hamburger from './Hamburger';

export default function Nav() {
    const [menuOpen, setMenuOpen] = useState(false);
    const { data, error } = useQuery(GET_ME, { skip: !Auth.loggedIn() });

    if (error?.graphQLErrors?.some(e => e.extensions?.code === 'UNAUTHENTICATED')) {
        Auth.logout();
        return null;
    }

    const isLetterAdmin = data?.me?.roles?.includes('LETTER_ADMIN');
    const isMaaliyaVolunteer = isLetterAdmin || data?.me?.roles?.includes('MAALIYA_VOLUNTEER');
    const isChatAdmin = data?.me?.roles?.includes('CHAT_ADMIN');

    const toggleMenu = () => setMenuOpen(!menuOpen);
    const closeMenu = () => setMenuOpen(false);

    const handleLogout = () => {
        Auth.logout();
    };

    return (
        <nav className="nav">
            <Link to="/pledges" className="navBrand" onClick={closeMenu}>
                AeB Umoor Maaliyah
            </Link>

            {Auth.loggedIn() && (
                <>
                    <ul className="navLinks">
                        <li>
                            <Link to="/letter" onClick={closeMenu}>Letter</Link>
                        </li>
                        {isLetterAdmin && (
                            <li>
                                <Link to="/review" onClick={closeMenu}>Review</Link>
                            </li>
                        )}
                        {isMaaliyaVolunteer && (
                            <li>
                                <Link to="/volunteer" onClick={closeMenu}>Volunteer</Link>
                            </li>
                        )}
                        {isMaaliyaVolunteer && (
                            <li>
                                <Link to="/checkin" onClick={closeMenu}>Check-In</Link>
                            </li>
                        )}
                        {isLetterAdmin && (
                            <li>
                                <Link to="/takhmeen" onClick={closeMenu}>Takhmeen</Link>
                            </li>
                        )}
                        <li>
                            <Link to="/wajebaat" onClick={closeMenu}>Wajebaat</Link>
                        </li>
                        <li>
                            <Link to="/health" onClick={closeMenu}>Health</Link>
                        </li>
                        <li>
                            <Link to="/reimbursements" onClick={closeMenu}>Reimbursements</Link>
                        </li>
                        {isLetterAdmin && (
                            <li>
                                <Link to="/admin" onClick={closeMenu}>Admin</Link>
                            </li>
                        )}
                        {isLetterAdmin && (
                            <li>
                                <Link to="/masjid" onClick={closeMenu}>Masjid</Link>
                            </li>
                        )}
                        {isChatAdmin && (
                            <li>
                                <Link to="/chat" onClick={closeMenu}>Assistant</Link>
                            </li>
                        )}
                        <li>
                            <button onClick={handleLogout}>Sign Out</button>
                        </li>
                    </ul>

                    <Hamburger isOpen={menuOpen} onClick={toggleMenu} />

                    <div className={`navMobileMenu ${menuOpen ? 'open' : ''}`}>
                        <Link to="/letter" onClick={closeMenu}>Letter</Link>
                        {isLetterAdmin && (
                            <Link to="/review" onClick={closeMenu}>Review</Link>
                        )}
                        {isMaaliyaVolunteer && (
                            <Link to="/volunteer" onClick={closeMenu}>Volunteer</Link>
                        )}
                        {isMaaliyaVolunteer && (
                            <Link to="/checkin" onClick={closeMenu}>Check-In</Link>
                        )}
                        {isLetterAdmin && (
                            <Link to="/takhmeen" onClick={closeMenu}>Takhmeen</Link>
                        )}
                        <Link to="/wajebaat" onClick={closeMenu}>Wajebaat</Link>
                        <Link to="/health" onClick={closeMenu}>Health</Link>
                        <Link to="/reimbursements" onClick={closeMenu}>Reimbursements</Link>
                        {isLetterAdmin && (
                            <Link to="/admin" onClick={closeMenu}>Admin</Link>
                        )}
                        {isLetterAdmin && (
                            <Link to="/masjid" onClick={closeMenu}>Masjid</Link>
                        )}
                        {isChatAdmin && (
                            <Link to="/chat" onClick={closeMenu}>Assistant</Link>
                        )}
                        <button onClick={() => { handleLogout(); closeMenu(); }}>
                            Sign Out
                        </button>
                    </div>
                </>
            )}
        </nav>
    );
}
