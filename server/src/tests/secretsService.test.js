jest.mock('../models/Secret', () => ({
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  findByIdAndDelete: jest.fn()
}));

const Secret = require('../models/Secret');
const secretsService = require('../services/secretsService');

function makeSecret(expiryDate) {
  return {
    expiryDate,
    toJSON: () => ({ id: 'secret-id', expiryDate })
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('secretsService', () => {
  test('creates only allowed metadata and adds computed status', async () => {
    const secret = makeSecret(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000));
    Secret.create.mockResolvedValue(secret);
    const body = { name: 'key', expiryDate: secret.expiryDate, secretValue: 'excluded' };

    await expect(secretsService.createSecret(body)).resolves.toMatchObject({ id: 'secret-id', status: 'Healthy' });
    expect(Secret.create).toHaveBeenCalledWith({ name: 'key', expiryDate: secret.expiryDate });
  });

  test('builds metadata filters, sorts by expiry, and filters computed status', async () => {
    const expiring = makeSecret(new Date(Date.now() + 5 * 24 * 60 * 60 * 1000));
    const healthy = makeSecret(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000));
    const sort = jest.fn().mockResolvedValue([expiring, healthy]);
    Secret.find.mockReturnValue({ sort });

    const result = await secretsService.getSecrets({
      status: 'Critical',
      owner: 'team',
      environment: 'prod',
      type: 'token'
    });

    expect(Secret.find).toHaveBeenCalledWith({ owner: 'team', environment: 'prod', type: 'token' });
    expect(sort).toHaveBeenCalledWith({ expiryDate: 1 });
    expect(result).toHaveLength(1);
    expect(result[0].status).toBe('Critical');
  });

  test('returns null for a missing secret and renews by clearing sent alerts', async () => {
    Secret.findById.mockResolvedValue(null);
    await expect(secretsService.getSecret('missing-id')).resolves.toBeNull();

    Secret.findByIdAndUpdate.mockResolvedValue(makeSecret(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)));
    await secretsService.renewSecret('secret-id', '2030-01-01');

    expect(Secret.findByIdAndUpdate).toHaveBeenCalledWith(
      'secret-id',
      { expiryDate: '2030-01-01', alertsSent: [] },
      { new: true, runValidators: true }
    );
  });

  test('summarizes all computed expiry statuses', async () => {
    Secret.find.mockResolvedValue([
      { expiryDate: new Date(Date.now() - 1) },
      { expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000) },
      { expiryDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000) },
      { expiryDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000) }
    ]);

    await expect(secretsService.getSummary()).resolves.toEqual({
      total: 4,
      Expired: 1,
      Critical: 1,
      Warning: 1,
      Healthy: 1
    });
    expect(Secret.find).toHaveBeenCalledWith({}, { expiryDate: 1 });
  });
});
