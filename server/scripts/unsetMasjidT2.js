const { clearanceDb } = require('../config/connection');

const run = async () => {
    const collection = clearanceDb.collection('masjid');
    const before = await collection.countDocuments({ t2: { $exists: true } });
    console.log(`Documents with t2: ${before}`);

    if (process.argv.includes('--apply')) {
        const result = await collection.updateMany({ t2: { $exists: true } }, { $unset: { t2: '' } });
        console.log(`Removed t2 from ${result.modifiedCount} documents`);
    } else {
        console.log('Dry run. Re-run with --apply to remove t2.');
    }
    await clearanceDb.close();
};

clearanceDb.asPromise().then(run).catch((err) => { console.error(err); process.exit(1); });
