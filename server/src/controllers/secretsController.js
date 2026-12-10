const Secret = require('../models/Secret');
const getExpiryStatus = require('../utils/status');
const asyncHandler = require('../utils/asyncHandler');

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

function notFound(res) {
  return res.status(404).json({ error: 'Secret not found.' });
}

exports.createSecret = asyncHandler(async (req, res) => {
  const secret = await Secret.create(pickMetadata(req.body));
  return res.status(201).json(withStatus(secret));
});

exports.getSecrets = asyncHandler(async (req, res) => {
  const { status, owner, environment, type } = req.query;
  const filter = {};
  if (owner) filter.owner = owner;
  if (environment) filter.environment = environment;
  if (type) filter.type = type;

  const secrets = await Secret.find(filter).sort({ expiryDate: 1 });
  const now = new Date();
  const results = secrets.map((secret) => withStatus(secret, now));
  return res.json(status ? results.filter((secret) => secret.status === status) : results);
});

exports.getSecret = asyncHandler(async (req, res) => {
  const secret = await Secret.findById(req.params.id);
  if (!secret) return notFound(res);
  return res.json(withStatus(secret));
});

exports.replaceSecret = asyncHandler(async (req, res) => {
  const secret = await Secret.findByIdAndUpdate(
    req.params.id,
    pickMetadata(req.body),
    { new: true, runValidators: true, overwrite: true }
  );
  if (!secret) return notFound(res);
  return res.json(withStatus(secret));
});

exports.deleteSecret = asyncHandler(async (req, res) => {
  const secret = await Secret.findByIdAndDelete(req.params.id);
  if (!secret) return notFound(res);
  return res.status(204).send();
});

exports.renewSecret = asyncHandler(async (req, res) => {
  const secret = await Secret.findByIdAndUpdate(
    req.params.id,
    { expiryDate: req.body.expiryDate, alertsSent: [] },
    { new: true, runValidators: true }
  );
  if (!secret) return notFound(res);
  return res.json(withStatus(secret));
});

exports.getSummary = asyncHandler(async (_req, res) => {
  const secrets = await Secret.find({}, { expiryDate: 1 });
  const summary = { total: secrets.length, Expired: 0, Critical: 0, Warning: 0, Healthy: 0 };
  const now = new Date();

  for (const secret of secrets) {
    summary[getExpiryStatus(secret.expiryDate, now)] += 1;
  }

  return res.json(summary);
});
