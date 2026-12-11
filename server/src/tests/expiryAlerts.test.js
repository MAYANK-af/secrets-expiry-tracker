jest.mock('../services/mailer', () => ({
  sendExpiryAlert: jest.fn().mockResolvedValue({})
}));

const Secret = require('../models/Secret');
const { sendExpiryAlert } = require('../services/mailer');
const { runExpiryAlerts } = require('../jobs/expiryAlerts');

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const now = new Date('2026-01-01T00:00:00.000Z');

function makeSecret(daysLeft, alertsSent = []) {
  const _id = `secret-${daysLeft}`;
  const expiryDate = new Date(now.getTime() + daysLeft * DAY_IN_MILLISECONDS);

  return {
    _id,
    name: `secret-${daysLeft}`,
    owner: 'platform-team',
    environment: 'production',
    expiryDate,
    alertsSent,
    secretValue: 'must-never-be-sent',
    updateOne: jest.fn()
  };
}

describe('runExpiryAlerts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test.each([30, 7, 1])('sends metadata-only email at %i days left', async (daysLeft) => {
    const secret = makeSecret(daysLeft);
    const updateResult = { modifiedCount: 1 };
    Secret.find = jest.fn().mockResolvedValue([secret]);
    Secret.updateOne = jest.fn().mockResolvedValue(updateResult);

    await expect(runExpiryAlerts(now)).resolves.toBe(1);

    expect(sendExpiryAlert).toHaveBeenCalledTimes(1);
    expect(sendExpiryAlert).toHaveBeenCalledWith({
      name: secret.name,
      owner: secret.owner,
      environment: secret.environment,
      expiryDate: secret.expiryDate,
      daysLeft
    });
    expect(Secret.updateOne).toHaveBeenCalledWith(
      { _id: secret._id, alertsSent: { $ne: String(daysLeft) } },
      { $addToSet: { alertsSent: { $each: [daysLeft === 30 ? 'Warning' : 'Critical', String(daysLeft)] } } }
    );
  });

  test.each([2, 8, 31])('skips email at %i days left', async (daysLeft) => {
    const secret = makeSecret(daysLeft);
    Secret.find = jest.fn().mockResolvedValue([secret]);
    Secret.updateOne = jest.fn().mockResolvedValue({ modifiedCount: 1 });

    await expect(runExpiryAlerts(now)).resolves.toBe(daysLeft <= 30 ? 1 : 0);

    expect(sendExpiryAlert).not.toHaveBeenCalled();
  });

  test('does not send an already-recorded threshold twice', async () => {
    const secret = makeSecret(7, ['7', 'Critical']);
    Secret.find = jest.fn().mockResolvedValue([secret]);
    Secret.updateOne = jest.fn().mockResolvedValue({ modifiedCount: 0 });

    await expect(runExpiryAlerts(now)).resolves.toBe(0);

    expect(sendExpiryAlert).not.toHaveBeenCalled();
  });

  test('releases the threshold claim when email delivery fails', async () => {
    const secret = makeSecret(1);
    Secret.find = jest.fn().mockResolvedValue([secret]);
    Secret.updateOne = jest.fn()
      .mockResolvedValueOnce({ modifiedCount: 1 })
      .mockResolvedValueOnce({ modifiedCount: 1 });
    sendExpiryAlert.mockRejectedValueOnce(new Error('SMTP unavailable'));

    await expect(runExpiryAlerts(now)).rejects.toThrow('SMTP unavailable');

    expect(Secret.updateOne).toHaveBeenLastCalledWith(
      { _id: secret._id },
      { $pull: { alertsSent: '1' } }
    );
  });
});
