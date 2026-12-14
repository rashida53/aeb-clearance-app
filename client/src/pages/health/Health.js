import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import Nav from '../../components/Nav';
import { formatCompactCurrency } from '../../components/NiyyatAmount';
import { GET_HEALTH_STATS } from './gql/queries';
import './Health.css';

const wholeFormatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
});

const formatWhole = (amount) => wholeFormatter.format(amount || 0);

const formatMonth = (month) =>
    new Date(`${month}-01T12:00:00`).toLocaleString('en-US', { month: 'short', year: '2-digit' });

const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const RING_RADIUS = 70;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const PledgeRing = ({ pledged, pending }) => {
    const pendingShare = pledged > 0 ? Math.min(pending / pledged, 1) : 0;
    const pendingLength = pendingShare * RING_CIRCUMFERENCE;

    return (
        <div className="healthRingWrap">
            <svg viewBox="0 0 180 180" className="healthRing" role="img" aria-label={`${percent(pending, pledged)}% of pledges pending`}>
                <circle cx="90" cy="90" r={RING_RADIUS} className="healthRingTrack">
                    <title>Pledged: {formatWhole(pledged)}</title>
                </circle>
                {pending > 0 && (
                    <circle
                        cx="90"
                        cy="90"
                        r={RING_RADIUS}
                        className="healthRingPending"
                        transform="rotate(-90 90 90)"
                        strokeDasharray={`${pendingLength} ${RING_CIRCUMFERENCE}`}
                    >
                        <title>Pending: {formatWhole(pending)}</title>
                    </circle>
                )}
                <text x="90" y="88" className="healthRingPct">{percent(pending, pledged)}%</text>
                <text x="90" y="112" className="healthRingCaption">pending</text>
            </svg>
            <ul className="healthLegend">
                <li>
                    <span className="healthSwatch healthSwatchPending" />
                    Pending <strong>{formatWhole(pending)}</strong>
                </li>
                <li>
                    <span className="healthSwatch healthSwatchPledged" />
                    Pledged <strong>{formatWhole(pledged)}</strong>
                </li>
            </ul>
        </div>
    );
};

const CompareBars = ({ pledged, pending, spent }) => {
    const max = Math.max(pledged, pending, spent, 1);
    const rows = [
        { label: 'Pledged', value: pledged },
        { label: 'Pending', value: pending },
        { label: 'Spent', value: spent },
    ];

    return (
        <div className="healthBars">
            {rows.map((row) => (
                <div className="healthBarRow" key={row.label}>
                    <div className="healthBarLabel">{row.label}</div>
                    <div className="healthBarTrack">
                        <div
                            className="healthBarFill"
                            style={{ width: `${(row.value / max) * 100}%` }}
                            title={`${row.label}: ${formatWhole(row.value)}`}
                        />
                    </div>
                    <div className="healthBarValue">{formatCompactCurrency(row.value)}</div>
                </div>
            ))}
            {pledged > 0 && (
                <p className="healthNote">
                    We have spent <strong>{percent(spent, pledged)}%</strong> of pledged amount.
                </p>
            )}
        </div>
    );
};

const MonthlySpend = ({ months }) => {
    const [active, setActive] = useState(null);
    const max = Math.max(...months.map((m) => m.amount), 1);

    return (
        <div className="healthColumns">
            {months.map((m, i) => (
                <button
                    type="button"
                    key={m.month}
                    className={`healthColumn ${active === m.month ? 'active' : ''}`}
                    onMouseEnter={() => setActive(m.month)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(m.month)}
                    onBlur={() => setActive(null)}
                    aria-label={`${formatMonth(m.month)}: ${formatWhole(m.amount)}`}
                >
                    <span className="healthColumnValue">{formatCompactCurrency(m.amount)}</span>
                    <span className="healthColumnBarArea">
                        <span className="healthColumnBar" style={{ '--pct': `${(m.amount / max) * 100}%` }} />
                    </span>
                    <span className="healthColumnLabel">{formatMonth(m.month)}</span>
                    {active === m.month && (
                        <span className={`healthTooltip ${i === 0 ? 'alignStart' : ''} ${i === months.length - 1 ? 'alignEnd' : ''}`}>
                            {formatMonth(m.month)}
                            <strong>{formatWhole(m.amount)}</strong>
                        </span>
                    )}
                </button>
            ))}
        </div>
    );
};

const Health = () => {
    const { data, loading, error } = useQuery(GET_HEALTH_STATS);
    const years = data?.getHealthStats?.years || [];
    const [selectedYear, setSelectedYear] = useState(null);
    const current = years.find((y) => y.year === selectedYear) || years[0];

    if (loading) {
        return (
            <>
                <Nav />
                <div className="pageContainer">
                    <div className="loadingState">Loading…</div>
                </div>
            </>
        );
    }

    if (error || !current) {
        return (
            <>
                <Nav />
                <div className="pageContainer">
                    <div className="formSubmitError">Error loading stats. Please refresh and try again.</div>
                </div>
            </>
        );
    }

    return (
        <>
            <Nav />
            <div className="pageContainer">
                <div className="healthHeader">
                    <h1>Umoor FMB</h1>
                </div>

                <div className="healthYearToggle" role="tablist">
                    {years.map((y) => (
                        <button
                            key={y.year}
                            type="button"
                            role="tab"
                            aria-selected={y.year === current.year}
                            className={`healthYearBtn ${y.year === current.year ? 'active' : ''}`}
                            onClick={() => setSelectedYear(y.year)}
                        >
                            {y.year}
                        </button>
                    ))}
                </div>

                <div className="healthStats">
                    <div className="healthStat">
                        <div className="healthStatLabel">Pledged</div>
                        <div className="healthStatValue">{formatWhole(current.pledged)}</div>
                    </div>
                    <div className="healthStat">
                        <div className="healthStatLabel">Pending</div>
                        <div className="healthStatValue">{formatWhole(current.pending)}</div>
                    </div>
                    <div className="healthStat">
                        <div className="healthStatLabel">Spent</div>
                        <div className="healthStatValue">{formatWhole(current.spent)}</div>
                    </div>
                </div>

                <div className="healthPanels">
                    {current.pledged > 0 && (
                        <div className="healthPanel">
                            <h2 className="healthPanelTitle">Pending Pledges</h2>
                            <PledgeRing pledged={current.pledged} pending={current.pending} />
                        </div>
                    )}
                    <div className="healthPanel">
                        <h2 className="healthPanelTitle">Expense Tracking</h2>
                        <CompareBars pledged={current.pledged} pending={current.pending} spent={current.spent} />
                    </div>
                </div>

                {current.monthlySpend.length > 0 && (
                    <div className="healthPanel healthPanelWide">
                        <h2 className="healthPanelTitle">Spending by Month</h2>
                        <MonthlySpend months={current.monthlySpend} />
                    </div>
                )}
            </div>
        </>
    );
};

export default Health;
