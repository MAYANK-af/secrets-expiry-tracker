function errorHandler(err, _req, res, next) {
  if (res.headersSent) return next(err);

  if (err.code === 11000) {
    return res.status(409).json({
      error: 'A secret with this name already exists in this environment.'
    });
  }

  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ error: err.message });
  }

  console.error(err);
  return res.status(500).json({ error: 'Internal server error.' });
}

module.exports = errorHandler;
