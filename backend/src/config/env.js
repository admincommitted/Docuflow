import path from 'node:path';
import dotenv from 'dotenv';

export const BACKEND_ROOT = path.resolve(import.meta.dirname, '..', '..');

dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });

const MIN_JWT_SECRET_LENGTH = 32;

function readJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error('[Auth] JWT_SECRET is missing or too short in backend/.env. The server will not start without it.');
  }
  return secret;
}

const listOf = (text) =>
  String(text || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

/** Settings read from backend/.env (and the process environment). */
export const env = Object.freeze({
  port: Number(process.env.PORT) || 5100,
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: listOf(process.env.CORS_ORIGINS),
  jwtSecret: readJwtSecret(),
  // web: one day; the phone app stays signed in for a month, counted again from each time it is opened
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  jwtMobileExpiresIn: process.env.JWT_MOBILE_EXPIRES_IN || '30d',
  jobsDisabled: process.env.DISABLE_JOBS === '1',
  database: Object.freeze({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 1433,
    instanceName: process.env.DB_INSTANCE_NAME || undefined,
    name: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    encrypt: process.env.DB_ENCRYPT === 'true',
  }),
  // the mailbox that receives the BOE / SB documents; only ever read (mailDocuments and mailImport)
  documentMail: Object.freeze({
    host: process.env.IMAP_HOST || 'imap.gmail.com',
    port: Number(process.env.IMAP_PORT) || 993,
    user: process.env.CHA_EMAIL,
    password: process.env.CHA_EMAIL_PASSWORD,
  }),
  // the customs mails -> jobs (modules/customs/mailImport). Off unless MAIL_IMPORT=1; FROM (yyyy-mm-dd) is only for the
  // very first run, empty = since the old app's last saved mail
  mailImport: Object.freeze({
    isOn: process.env.MAIL_IMPORT === '1',
    from: process.env.MAIL_IMPORT_FROM || '',
  }),
  // ULIP (government tracking): LDB, ACMES and ICEGATE lookups of one shipment
  ulip: Object.freeze({
    baseUrl: process.env.ULIP_BASE_URL || 'https://www.ulip.dpiit.gov.in/ulip/v1.0.0/',
    username: process.env.ULIP_USERNAME,
    password: process.env.ULIP_PASSWORD,
  }),
  docs: Object.freeze({
    root: process.env.DOCS_ROOT || 'D:\\',
    viewPrefix: process.env.DOCS_VIEW_PREFIX || '../D Drive/',
  }),
});

export const LOGS_DIR = path.join(BACKEND_ROOT, 'logs');
