const path = require('path');
const dotenv = require('dotenv');

dotenv.config({
  path: path.resolve(__dirname, '../../.env'),
  override: true,
});

function parseAdminEmails(input) {
  return (input || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function parseCsv(input) {
  return (input || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

module.exports = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: process.env.PORT || 3000,
  AWS_REGION: process.env.AWS_REGION || 'ap-south-1',
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || '',
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || '',
  AWS_SESSION_TOKEN: process.env.AWS_SESSION_TOKEN || '',
  JWT_SECRET: process.env.JWT_SECRET || 'unsafe-dev-secret',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  ADMIN_EMAILS: parseAdminEmails(process.env.ADMIN_EMAILS),
  ELECTIONS_TABLE: process.env.ELECTIONS_TABLE || 'evote-elections',
  CANDIDATES_TABLE: process.env.CANDIDATES_TABLE || 'evote-candidates',
  VOTES_TABLE: process.env.VOTES_TABLE || 'evote-votes',
  USERS_TABLE: process.env.USERS_TABLE || 'evote-users',
  S3_BUCKET: process.env.S3_BUCKET || '',
  CORS_ORIGINS: parseCsv(process.env.CORS_ORIGINS),
};
