const cron = require('node-cron');
const Secret = require('../models/Secret');
const getExpiryStatus = require('../utils/status');
const { sendExpiryAlert } = require('../services/mailer');

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const ALERT_THRESHOLDS = new Set([30, 7, 1]);

async function runExpiryAlerts(now = new Date()) {
  const horizon = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const candidates = await Secret.find({ expiryDate: { $lte: horizon } });
  let updated = 0;

  for (const secret of candidates) {
    const status = getExpiryStatus(secret.expiryDate, now);
    if (status === 'Healthy' || status === 'Expired') continue;

    const daysLeft = Math.ceil(
      (new Date(secret.expiryDate).getTime() - now.getTime()) / DAY_IN_MILLISECONDS
    );
    const isThreshold = ALERT_THRESHOLDS.has(daysLeft);
    const threshold = String(daysLeft);
    const alertAlreadySent = Array.isArray(secret.alertsSent)
      && secret.alertsSent.includes(status);

    if (isThreshold) {
      const claim = await Secret.updateOne(
        { _id: secret._id, alertsSent: { $ne: threshold } },
        { $addToSet: { alertsSent: { $each: [status, threshold] } } }
      );

      if (claim.modifiedCount === 0) continue;

      try {
        await sendExpiryAlert({
          name: secret.name,
          owner: secret.owner,
          environment: secret.environment,
          expiryDate: secret.expiryDate,
          daysLeft
        });
      } catch (error) {
        await Secret.updateOne(
          { _id: secret._id },
          { $pull: { alertsSent: threshold } }
        );
        throw error;
      }

      updated += 1;
      continue;
    }

    if (alertAlreadySent) continue;

    const result = await Secret.updateOne(
      { _id: secret._id },
      { $addToSet: { alertsSent: status } }
    );
    if (result.modifiedCount > 0) updated += 1;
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
