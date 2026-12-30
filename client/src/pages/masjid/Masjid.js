import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useLazyQuery, useMutation } from '@apollo/client';
import Nav from '../../components/Nav';
import NiyyatAmount from '../../components/NiyyatAmount';
import { GET_MASJID_DASHBOARD, GET_ALL_ACTIVE_USERS, GET_MASJID_NIYYAT_FOR_USER } from './gql/queries';
import { UPSERT_MASJID_NIYYAT } from './gql/mutations';
import MasjidBuild, { hasWebGl } from './build/MasjidBuild';

const formatWholeCurrency = (amount) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);

// Compact millions form (e.g. $4.69M) — keeps the milestone labels from
// overlapping now that the bar spans the full width of the card.
const formatMillions = (amount) => `$${((amount || 0) / 1e6).toFixed(2)}M`;

const ANIM_DURATION = 2000;

function OverallBar({ t1, adaa }) {
    const targetPct = t1 > 0 ? Math.min((adaa / t1) * 100, 100) : 0;

    const [animPct, setAnimPct] = useState(0);
    const [displayAdaa, setDisplayAdaa] = useState(0);
    const started = useRef(false);
    const sectionRef = useRef(null);

    useEffect(() => {
        if (started.current || !adaa) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting || started.current) return;
                started.current = true;
                observer.disconnect();
                const start = performance.now();
                const tick = (now) => {
                    const elapsed = now - start;
                    const progress = Math.min(elapsed / ANIM_DURATION, 1);
                    const eased = 1 - Math.pow(1 - progress, 3);
                    setAnimPct(targetPct * eased);
                    setDisplayAdaa(Math.round(adaa * eased));
                    if (progress < 1) requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            },
            { threshold: 0.3 }
        );
        if (sectionRef.current) observer.observe(sectionRef.current);
        return () => observer.disconnect();
    }, [adaa, targetPct]);

    return (
        <div className="adminSection" ref={sectionRef}>
            <h2 className="adminSectionTitle">Overall</h2>
            <div className="niyyatBarWrap">
                <div className="niyyatTrack">
                    <div className="niyyatFill" style={{ width: `${animPct}%` }} />
                    <div className="niyyatMilestone niyyatMilestoneEnd" style={{ right: 0 }}>
                        <div className="niyyatMilestoneLine" />
                        <div className="niyyatMilestoneLabel">
                            <span className="niyyatMilestoneName">Niyyat</span>
                            <NiyyatAmount full={formatMillions(t1)} short={formatMillions(t1)} />
                        </div>
                    </div>
                    <div className="niyyatAdaa">
                        <span className="niyyatMilestoneName">Adaa</span>
                        <NiyyatAmount full={formatWholeCurrency(displayAdaa)} short={formatMillions(displayAdaa)} />
                    </div>
                </div>
            </div>
        </div>
    );
}

const MASJID_GOAL = Number(process.env.REACT_APP_MASJID_GOAL) || 12000000;

function OverallBuild({ t1, adaa }) {
    const goal = MASJID_GOAL > 0 ? MASJID_GOAL : t1;
    const pledgedFraction = goal > 0 ? Math.min(t1 / goal, 1) : 0;
    const paidFraction = goal > 0 ? Math.min(adaa / goal, 1) : 0;
    const [progress, setProgress] = useState({ pledged: 0, paid: 0 });
    const [replayKey, setReplayKey] = useState(0);

    if (!hasWebGl()) return <OverallBar t1={t1} adaa={adaa} />;

    const shownT1 = Math.round(t1 * progress.pledged);
    const shownAdaa = Math.round(adaa * progress.paid);
    const hasGoal = MASJID_GOAL > 0;
    const niyyatPct = Math.round(pledgedFraction * 100 * progress.pledged);
    const adaaPct = Math.round((t1 > 0 ? adaa / t1 : 0) * 100 * progress.paid);

    return (
        <div className="adminSection masjidBuildSection">
            <h2 className="adminSectionTitle">Overall</h2>
            <div className="masjidBuildStage">
                <MasjidBuild
                    pledgedFraction={pledgedFraction}
                    paidFraction={paidFraction}
                    replayKey={replayKey}
                    onProgress={setProgress}
                />
                <div className="masjidBuildLegend">
                    <div className="masjidBuildLegendRow">
                        <span className="masjidBuildSwatch masjidBuildSwatchGlass" />
                        <span>Niyyat{hasGoal ? ` · ${niyyatPct}% of goal` : ''}</span>
                    </div>
                    <div className="masjidBuildLegendRow">
                        <span className="masjidBuildSwatch masjidBuildSwatchColor" />
                        <span>Adaa · {adaaPct}% of Niyyat</span>
                    </div>
                </div>
                <button
                    type="button"
                    className="masjidBuildReplay"
                    onClick={() => {
                        setProgress({ pledged: 0, paid: 0 });
                        setReplayKey((k) => k + 1);
                    }}
                >
                    Replay
                </button>
            </div>
            <div className="masjidBuildStats">
                <div>
                    <span className="niyyatMilestoneName">Adaa</span>
                    <NiyyatAmount full={formatWholeCurrency(shownAdaa)} short={formatMillions(shownAdaa)} />
                </div>
                <div>
                    <span className="niyyatMilestoneName">Niyyat</span>
                    <NiyyatAmount full={formatWholeCurrency(shownT1)} short={formatMillions(shownT1)} />
                </div>
                {hasGoal && (
                    <div>
                        <span className="niyyatMilestoneName">Goal</span>
                        <NiyyatAmount full={formatMillions(goal)} short={formatMillions(goal)} />
                    </div>
                )}
            </div>
        </div>
    );
}

function TakhmeenForm({ onSaved }) {
    const { data: usersData } = useQuery(GET_ALL_ACTIVE_USERS);
    const [getNiyyat, { data: niyyatData }] = useLazyQuery(GET_MASJID_NIYYAT_FOR_USER, { fetchPolicy: 'network-only' });
    const [upsertMasjidNiyyat] = useMutation(UPSERT_MASJID_NIYYAT);

    const [searchTerm, setSearchTerm] = useState('');
    const [selectedUser, setSelectedUser] = useState(null);
    const [t1, setT1] = useState('');
    const [saving, setSaving] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');

    const allUsers = usersData?.getAllActiveUsers || [];
    const filtered = searchTerm.length >= 2
        ? allUsers.filter((u) => u.fullName.toLowerCase().includes(searchTerm.toLowerCase())).slice(0, 10)
        : [];

    useEffect(() => {
        const n = niyyatData?.getMasjidNiyyatForUser;
        if (!n) return;
        setT1(n.t1 != null ? String(n.t1) : '');
    }, [niyyatData]);

    const handleSelectUser = (user) => {
        setSelectedUser(user);
        setSearchTerm('');
        setT1('');
        setSuccess('');
        setError('');
        getNiyyat({ variables: { userId: user._id } });
    };

    const handleSave = async () => {
        setSaving(true);
        setError('');
        setSuccess('');
        try {
            await upsertMasjidNiyyat({
                variables: { userId: selectedUser._id, t1: parseFloat(t1) || 0 },
            });
            setSuccess('Saved');
            if (onSaved) onSaved();
        } catch (err) {
            setError(err.message);
        }
        setSaving(false);
    };

    const isValid = selectedUser && t1;

    return (
        <div className="adminSection">
            <h2 className="adminSectionTitle">Takhmeen</h2>

            <div className="ciSearch">
                <input
                    className="ciSearchInput"
                    type="text"
                    placeholder="HOF Name"
                    value={selectedUser ? selectedUser.fullName : searchTerm}
                    onChange={(e) => { setSearchTerm(e.target.value); setSelectedUser(null); setT1(''); setSuccess(''); }}
                />
                {filtered.length > 0 && !selectedUser && (
                    <div className="ciSearchResults">
                        {filtered.map((u) => (
                            <div key={u._id} className="ciSearchItem" onClick={() => handleSelectUser(u)}>
                                <span className="ciSearchName">{u.fullName}</span>
                                <span className="ciSearchIts">{u.hofIts}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {selectedUser && (
                <div className="masjidTakhmeenFields">
                    <div className="masjidTakhmeenUser">
                        <span className="masjidTakhmeenName">{selectedUser.fullName}</span>
                        <span className="masjidTakhmeenIts">ITS: {selectedUser.hofIts}</span>
                    </div>
                    <div className="adminFormGroup">
                        <label>Niyyat</label>
                        <input type="number" value={t1} onChange={(e) => setT1(e.target.value)} min="0" className="masjidTakhmeenInput" />
                    </div>
                    {error && <p className="adminError">{error}</p>}
                    {success && <p className="adminSuccess">{success}</p>}
                </div>
            )}
            {selectedUser && (
                <div className="masjidTakhmeenAction">
                    <button className="adminBtn" onClick={handleSave} disabled={!isValid || saving}>
                        {saving ? 'Saving...' : 'Save'}
                    </button>
                </div>
            )}
        </div>
    );
}

function MasjidTable({ rows }) {
    const [sortBy, setSortBy] = useState('NAME');
    const [progressFilter, setProgressFilter] = useState('ALL');
    const [zoneFilter, setZoneFilter] = useState('ALL');

    const zones = [...new Set(rows.map((r) => r.user.zone).filter(Boolean))].sort();

    const filtered = rows.filter((r) => {
        if (zoneFilter !== 'ALL' && r.user.zone !== zoneFilter) return false;
        if (progressFilter === 'PENDING') return r.pending;
        if (progressFilter === 'BELOW_50') return !r.pending && r.progress < 50;
        if (progressFilter === '50_TO_99') return !r.pending && r.progress >= 50 && r.progress < 100;
        if (progressFilter === 'COMPLETE') return !r.pending && r.progress >= 100;
        return true;
    });

    const sorted = [...filtered].sort((a, b) => {
        if (sortBy === 'NAME') return a.user.fullName.localeCompare(b.user.fullName);
        if (sortBy === 'ZONE') return (a.user.zone || '').localeCompare(b.user.zone || '');
        if (sortBy === 'TAKHMEEN') return (b.t1 || 0) - (a.t1 || 0);
        if (sortBy === 'PROGRESS') {
            if (a.pending && b.pending) return a.user.fullName.localeCompare(b.user.fullName);
            if (a.pending) return 1;
            if (b.pending) return -1;
            return b.progress - a.progress;
        }
        return 0;
    });

    const handleSort = (col) => setSortBy(col);

    return (
        <div className="adminSection">
            <h2 className="adminSectionTitle">HOF Dashboard</h2>

            <div className="adminControls">
                <div className="adminFormGroup">
                    <label>Zone</label>
                    <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)}>
                        <option value="ALL">All</option>
                        {zones.map((z) => (
                            <option key={z} value={z}>{z}</option>
                        ))}
                    </select>
                </div>
                <div className="adminFormGroup">
                    <label>Progress</label>
                    <select value={progressFilter} onChange={(e) => setProgressFilter(e.target.value)}>
                        <option value="ALL">All</option>
                        <option value="PENDING">Pending</option>
                        <option value="BELOW_50">Below 50%</option>
                        <option value="50_TO_99">50% – 99%</option>
                        <option value="COMPLETE">100%+</option>
                    </select>
                </div>
            </div>

            <div className="adminTableWrapper">
                <table className="adminTable">
                    <thead>
                        <tr>
                            <th className="masjidSortable" onClick={() => handleSort('NAME')}>
                                Name {sortBy === 'NAME' && '▾'}
                            </th>
                            <th className="masjidSortable" onClick={() => handleSort('ZONE')}>
                                Zone {sortBy === 'ZONE' && '▾'}
                            </th>
                            <th className="masjidSortable" onClick={() => handleSort('TAKHMEEN')}>
                                Takhmeen {sortBy === 'TAKHMEEN' && '▾'}
                            </th>
                            <th>Adaa</th>
                            <th className="masjidSortable" onClick={() => handleSort('PROGRESS')}>
                                Progress {sortBy === 'PROGRESS' && '▾'}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {sorted.map((r) => (
                            <tr key={r.user._id}>
                                <td>{r.user.fullName}</td>
                                <td>{r.user.zone || '—'}</td>
                                <td>{r.pending ? '—' : formatWholeCurrency(r.t1)}</td>
                                <td>{r.pending ? '—' : formatWholeCurrency(r.adaa)}</td>
                                <td>
                                    {r.pending ? (
                                        <span className="masjidPending">PENDING</span>
                                    ) : (
                                        <div className="masjidProgressCell">
                                            <div className="masjidProgressTrack">
                                                <div
                                                    className="masjidProgressFill"
                                                    style={{ width: `${Math.min(r.progress, 100)}%` }}
                                                />
                                            </div>
                                            <span className="masjidProgressPct">{r.progress}%</span>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default function MasjidPage() {
    const { data, loading, refetch } = useQuery(GET_MASJID_DASHBOARD);
    const rows = data?.getMasjidDashboard || [];

    const totalT1 = rows.reduce((s, r) => s + (r.t1 || 0), 0);
    const totalAdaa = rows.reduce((s, r) => s + (r.adaa || 0), 0);

    return (
        <>
            <Nav />
            <div className="pageContainer">
                <div className="adminHeader">
                    <h1>Masjid</h1>
                </div>

                {loading ? (
                    <p>Loading...</p>
                ) : (
                    <>
                        <OverallBuild t1={totalT1} adaa={totalAdaa} />
                        <TakhmeenForm onSaved={refetch} />
                        <MasjidTable rows={rows} />
                    </>
                )}
            </div>
        </>
    );
}
