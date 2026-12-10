const getExpiryStatus = require('../utils/status');

describe('getExpiryStatus', () => {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const afterDays = (days) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  test('returns Expired at or before the reference time', () => {
    expect(getExpiryStatus(now, now)).toBe('Expired');
    expect(getExpiryStatus(afterDays(-1), now)).toBe('Expired');
  });

  test('returns Critical through exactly seven days', () => {
    expect(getExpiryStatus(afterDays(1), now)).toBe('Critical');
    expect(getExpiryStatus(afterDays(7), now)).toBe('Critical');
    expect(getExpiryStatus(afterDays(7 + 1 / 24), now)).toBe('Warning');
  });

  test('returns Warning through exactly thirty days', () => {
    expect(getExpiryStatus(afterDays(30), now)).toBe('Warning');
    expect(getExpiryStatus(afterDays(30 + 1 / 24), now)).toBe('Healthy');
  });

  test('rejects invalid date inputs', () => {
    expect(() => getExpiryStatus('not-a-date', now)).toThrow(TypeError);
  });
});
