const nodemailer = require('nodemailer');

let transportPromise;
let usingEthereal = false;

async function getTransport() {
  if (!transportPromise) {
    transportPromise = createTransport();
  }
  return transportPromise;
}

async function createTransport() {
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined
    });
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SMTP_HOST is required in production to send expiry alerts.');
  }

  const account = await nodemailer.createTestAccount();
  usingEthereal = true;
  return nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: { user: account.user, pass: account.pass }
  });
}

async function sendExpiryAlert(secret) {
  const transport = await getTransport();
  const result = await transport.sendMail({
    from: process.env.ALERT_FROM || 'secrets-expiry-tracker@example.com',
    to: process.env.ALERT_TO || 'alerts@example.com',
    subject: `Secret expiry alert: ${secret.name} (${secret.daysLeft} day${secret.daysLeft === 1 ? '' : 's'} left)`,
    text: [
      `Secret: ${secret.name}`,
      `Owner: ${secret.owner}`,
      `Environment: ${secret.environment}`,
      `Expiry date: ${new Date(secret.expiryDate).toISOString()}`,
      `Days left: ${secret.daysLeft}`
    ].join('\n')
  });

  if (usingEthereal) {
    console.log('Expiry alert preview:', nodemailer.getTestMessageUrl(result));
  }

  return result;
}

module.exports = { sendExpiryAlert };
