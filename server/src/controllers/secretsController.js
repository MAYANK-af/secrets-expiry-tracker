const asyncHandler = require('../utils/asyncHandler');
const secretsService = require('../services/secretsService');

function notFound(res) {
  return res.status(404).json({ error: 'Secret not found.' });
}

exports.createSecret = asyncHandler(async (req, res) => {
  const secret = await secretsService.createSecret(req.body);
  return res.status(201).json(secret);
});

exports.getSecrets = asyncHandler(async (req, res) => {
  const secrets = await secretsService.getSecrets(req.query);
  return res.json(secrets);
});

exports.getSecret = asyncHandler(async (req, res) => {
  const secret = await secretsService.getSecret(req.params.id);
  if (!secret) return notFound(res);
  return res.json(secret);
});

exports.replaceSecret = asyncHandler(async (req, res) => {
  const secret = await secretsService.replaceSecret(req.params.id, req.body);
  if (!secret) return notFound(res);
  return res.json(secret);
});

exports.deleteSecret = asyncHandler(async (req, res) => {
  const secret = await secretsService.deleteSecret(req.params.id);
  if (!secret) return notFound(res);
  return res.status(204).send();
});

exports.renewSecret = asyncHandler(async (req, res) => {
  const secret = await secretsService.renewSecret(req.params.id, req.body.expiryDate);
  if (!secret) return notFound(res);
  return res.json(secret);
});

exports.getSummary = asyncHandler(async (_req, res) => {
  const summary = await secretsService.getSummary();
  return res.json(summary);
});
