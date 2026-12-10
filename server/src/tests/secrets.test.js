const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../../app');
const Secret = require('../models/Secret');
const { runExpiryAlerts } = require('../jobs/expiryAlerts');

let mongoServer;

const futureDate = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const secretPayload = (overrides = {}) => ({
  name: 'payments-key',
  type: 'api_key',
  owner: 'payments-team',
  environment: 'production',
  expiryDate: futureDate(60),
  usedIn: ['billing-api'],
  notes: 'Rotate before renewal.',
  ...overrides
});

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await Secret.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('secret metadata API', () => {
  test('creates metadata and never persists a submitted secret value', async () => {
    const response = await request(app)
      .post('/api/secrets')
      .send(secretPayload({ secretValue: 'must-not-be-saved' }))
      .expect(201);

    expect(response.body.name).toBe('payments-key');
    expect(response.body.secretValue).toBeUndefined();
    const stored = await Secret.findById(response.body.id).lean();
    expect(stored.secretValue).toBeUndefined();
  });

  test('returns 400 for invalid metadata and invalid query filters', async () => {
    await request(app)
      .post('/api/secrets')
      .send(secretPayload({ type: 'password' }))
      .expect(400);

    await request(app).get('/api/secrets?status=urgent').expect(400);
  });

  test('returns 409 when name and environment are duplicated', async () => {
    await request(app).post('/api/secrets').send(secretPayload()).expect(201);
    const response = await request(app)
      .post('/api/secrets')
      .send(secretPayload({ type: 'token' }))
      .expect(409);

    expect(response.body.error).toMatch(/already exists/i);
  });

  test('filters by metadata and computed status and returns a summary', async () => {
    await request(app)
      .post('/api/secrets')
      .send(secretPayload({ expiryDate: futureDate(5) }))
      .expect(201);
    await request(app)
      .post('/api/secrets')
      .send(secretPayload({
        name: 'staging-token',
        type: 'token',
        environment: 'staging',
        expiryDate: futureDate(45)
      }))
      .expect(201);

    const filtered = await request(app)
      .get('/api/secrets?status=Critical&owner=payments-team&environment=production&type=api_key')
      .expect(200);
    expect(filtered.body).toHaveLength(1);
    expect(filtered.body[0].status).toBe('Critical');

    const summary = await request(app).get('/api/secrets/summary').expect(200);
    expect(summary.body).toMatchObject({ total: 2, Critical: 1, Healthy: 1 });
  });

  test('supports read, replace, renew, delete, and missing records', async () => {
    const created = await request(app).post('/api/secrets').send(secretPayload()).expect(201);

    await request(app).get(`/api/secrets/${created.body.id}`).expect(200);
    await request(app)
      .put(`/api/secrets/${created.body.id}`)
      .send(secretPayload({ name: 'updated-key' }))
      .expect(200);
    const renewed = await request(app)
      .patch(`/api/secrets/${created.body.id}/renew`)
      .send({ expiryDate: futureDate(90) })
      .expect(200);
    expect(renewed.body.alertsSent).toEqual([]);
    await request(app).delete(`/api/secrets/${created.body.id}`).expect(204);
    await request(app).get(`/api/secrets/${created.body.id}`).expect(404);
  });

  test('daily job marks metadata when an expiry enters the alert window only once', async () => {
    const secret = await Secret.create(secretPayload({ expiryDate: futureDate(5) }));
    const now = new Date();

    expect(await runExpiryAlerts(now)).toBe(1);
    expect(await runExpiryAlerts(now)).toBe(0);
    const updated = await Secret.findById(secret._id);
    expect(updated.alertsSent).toContain('Critical');
  });
});
