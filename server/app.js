const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const secretsRoutes = require('./src/routes/secretsRoutes');
const errorHandler = require('./src/middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/secrets', secretsRoutes);
app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use(errorHandler);

module.exports = app;
