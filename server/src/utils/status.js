const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

function getExpiryStatus(expiryDate, now = new Date()) {
  const expiryTime = new Date(expiryDate).getTime();
  const currentTime = new Date(now).getTime();

  if (Number.isNaN(expiryTime) || Number.isNaN(currentTime)) {
    throw new TypeError('expiryDate and now must be valid dates.');
  }

  const remainingTime = expiryTime - currentTime;

  if (remainingTime <= 0) return 'Expired';
  if (remainingTime <= 7 * DAY_IN_MILLISECONDS) return 'Critical';
  if (remainingTime <= 30 * DAY_IN_MILLISECONDS) return 'Warning';
  return 'Healthy';
}

module.exports = getExpiryStatus;
