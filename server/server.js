require('dotenv').config();
const app = require('./app');
const connectDB = require('./src/config/db');
const { scheduleExpiryAlerts } = require('./src/jobs/expiryAlerts');

async function startServer() {
  await connectDB();
  scheduleExpiryAlerts();

  const port = Number(process.env.PORT) || 3000;
  return app.listen(port, () => {
    console.log(`Secrets Expiry Tracker API listening on port ${port}.`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start the Secrets Expiry Tracker API:', err);
    process.exitCode = 1;
  });
}

module.exports = startServer;
