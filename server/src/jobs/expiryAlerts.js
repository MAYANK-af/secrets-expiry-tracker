const cron = require('node-cron');
const Secret = require('../models/Secret');
const getExpiryStatus = require('../utils/status');

async function runExpiryAlerts(now = new Date()) {
  const horizon = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const candidates = await Secret.find({ expiryDate: { $lte: horizon } });
  let updated = 0;

  for (const secret of candidates) {
    const status = getExpiryStatus(secret.expiryDate, now);
    if (status === 'Healthy' || secret.alertsSent.includes(status)) continue;

    await Secret.updateOne(
      { _id: secret._id },
      { $addToSet: { alertsSent: status } }
    );
    updated += 1;
  }

  return updated;
}

function scheduleExpiryAlerts() {
  return cron.schedule('0 0 * * *', () => {
    runExpiryAlerts().catch((err) => {
      console.error('Daily expiry alert job failed:', err);
    });
  });
}

module.exports = { runExpiryAlerts, scheduleExpiryAlerts };
