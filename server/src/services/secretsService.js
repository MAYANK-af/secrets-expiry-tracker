const Secret = require('../models/Secret');
const getExpiryStatus = require('../utils/status');

const METADATA_FIELDS = [
  'name',
  'type',
  'owner',
  'environment',
  'expiryDate',
  'usedIn',
  'notes',
  'alertsSent'
];

function pickMetadata(body) {
  return METADATA_FIELDS.reduce((metadata, field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) metadata[field] = body[field];
    return metadata;
  }, {});
}

function withStatus(secret, now = new Date()) {
  const item = secret.toJSON();
  item.status = getExpiryStatus(item.expiryDate, now);
  return item;
}

async function createSecret(body) {
  const secret = await Secret.create(pickMetadata(body));
  return withStatus(secret);
}

async function getSecrets({ status, owner, environment, type }) {
  const filter = {};
  if (owner) filter.owner = owner;
  if (environment) filter.environment = environment;
  if (type) filter.type = type;

  const secrets = await Secret.find(filter).sort({ expiryDate: 1 });
  const now = new Date();
  const results = secrets.map((secret) => withStatus(secret, now));
  return status ? results.filter((secret) => secret.status === status) : results;
}

async function getSecret(id) {
  const secret = await Secret.findById(id);
  return secret ? withStatus(secret) : null;
}

async function replaceSecret(id, body) {
  const secret = await Secret.findByIdAndUpdate(
    id,
    pickMetadata(body),
    { new: true, runValidators: true, overwrite: true }
  );
  return secret ? withStatus(secret) : null;
}

async function deleteSecret(id) {
  return Secret.findByIdAndDelete(id);
}

async function renewSecret(id, expiryDate) {
  const secret = await Secret.findByIdAndUpdate(
    id,
    { expiryDate, alertsSent: [] },
    { new: true, runValidators: true }
  );
  return secret ? withStatus(secret) : null;
}

async function getSummary() {
  const secrets = await Secret.find({}, { expiryDate: 1 });
  const summary = { total: secrets.length, Expired: 0, Critical: 0, Warning: 0, Healthy: 0 };
  const now = new Date();

  for (const secret of secrets) {
    summary[getExpiryStatus(secret.expiryDate, now)] += 1;
  }

  return summary;
}

module.exports = {
  createSecret,
  getSecrets,
  getSecret,
  replaceSecret,
  deleteSecret,
  renewSecret,
  getSummary
};
