require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { runExpiryAlerts } = require('./expiryAlerts');

async function main() {
  try {
    await connectDB();
    const sent = await runExpiryAlerts();
    console.log(`Expiry alert job completed; processed ${sent} alert(s).`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error('Expiry alert job failed:', error);
  process.exitCode = 1;
});
