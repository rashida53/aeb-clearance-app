const { Pledge, QBOpen, MenuItem } = require('../models');

const YEARS = [
    { year: '1445-46', qbPrefix: 'FMB-1445-', start: '2024-04-15', end: '2025-03-29', acceptedOnly: false },
    { year: '1446-47', qbPrefix: 'FMB-1446-', start: '2025-03-30', end: '2026-02-28', acceptedOnly: false },
    { year: '1447-48', qbPrefix: 'FMB-1447-', start: '2026-03-01', end: '2027-02-04', acceptedOnly: true },
    { year: '1448-49', qbPrefix: 'FMB-1448-', start: '2027-03-01', end: '2028-01-21', acceptedOnly: true },
];

const OVERHEAD = 1.08;
const TIMEZONE = 'America/Chicago';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let cache = null;
let cachedAt = 0;
let inFlight = null;

const sumOf = (rows) => rows[0]?.total || 0;

const computeYear = async ({ year, qbPrefix, start, end, acceptedOnly }) => {
    const [pledgeRows, pendingRows, spendRows] = await Promise.all([
        Pledge.aggregate([
            { $match: acceptedOnly ? { period: year, status: 'ACCEPTED' } : { period: year } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        QBOpen.aggregate([
            { $match: { qb_id: { $regex: `^${qbPrefix}` } } },
            { $group: { _id: null, total: { $sum: '$balance' } } },
        ]),
        MenuItem.aggregate([
            { $match: { amount: { $type: 'number' } } },
            {
                $addFields: {
                    localDay: { $dateToString: { format: '%Y-%m-%d', date: '$menuDate', timezone: TIMEZONE } },
                },
            },
            { $match: { localDay: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
    ]);

    const pledged = sumOf(pledgeRows);
    const pending = sumOf(pendingRows);
    const spent = sumOf(spendRows) * OVERHEAD;

    return {
        year,
        pledged,
        pending,
        spent,
    };
};

const currentYear = () => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: TIMEZONE });
    const started = YEARS.filter((y) => y.start <= today);
    return (started[started.length - 1] || YEARS[0]).year;
};

const withCurrent = (stats) => {
    const current = currentYear();
    return { years: stats.years.map((y) => ({ ...y, isCurrent: y.year === current })) };
};

const loadStats = async () => {
    if (cache && Date.now() - cachedAt < CACHE_TTL_MS) {
        return cache;
    }
    if (!inFlight) {
        inFlight = Promise.all(YEARS.map(computeYear))
            .then((years) => {
                cache = { years };
                cachedAt = Date.now();
                return cache;
            })
            .finally(() => {
                inFlight = null;
            });
    }
    return inFlight;
};

const getHealthStats = async () => withCurrent(await loadStats());

module.exports = { getHealthStats };
