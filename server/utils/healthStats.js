const { Pledge, QBOpen, MenuItem } = require('../models');

const YEARS = [
    { year: '1447-48', qbPrefix: 'FMB-1447-', start: '2026-03-01', end: '2027-02-04' },
    { year: '1448-49', qbPrefix: 'FMB-1448-', start: '2027-03-01', end: '2028-01-21' },
];

const OVERHEAD = 1.08;
const TIMEZONE = 'America/Chicago';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let cache = null;
let cachedAt = 0;
let inFlight = null;

const sumOf = (rows) => rows[0]?.total || 0;

const computeYear = async ({ year, qbPrefix, start, end }) => {
    const [pledgeRows, pendingRows, monthRows] = await Promise.all([
        Pledge.aggregate([
            { $match: { period: year, status: { $ne: 'DECLINED' } } },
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
            { $group: { _id: { $substrBytes: ['$localDay', 0, 7] }, total: { $sum: '$amount' } } },
            { $sort: { _id: 1 } },
        ]),
    ]);

    const pledged = sumOf(pledgeRows);
    const pending = sumOf(pendingRows);
    const monthlySpend = monthRows.map((m) => ({ month: m._id, amount: m.total * OVERHEAD }));
    const spent = monthlySpend.reduce((sum, m) => sum + m.amount, 0);

    return {
        year,
        pledged,
        pending,
        spent,
        monthlySpend,
    };
};

const getHealthStats = async () => {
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

module.exports = { getHealthStats };
