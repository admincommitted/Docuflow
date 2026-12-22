import fs from 'node:fs';
import { appSetting } from '../appSettings/appSettings.service.js';
import path from 'node:path';
import qrcode from 'qrcode';
import whatsappWeb from 'whatsapp-web.js';
import { BACKEND_ROOT } from '../../config/env.js';
import { ApiError, BadRequestError } from '../../core/http/index.js';

// WhatsApp Web with a QR login (whatsapp-web.js, as EagleView does it): a hidden Chrome keeps WhatsApp Web open and
// the documents are sent from the company number scanned once. No API key. Only one server may run it (WHATSAPP_WEB=1).
// The login is kept in backend/.whatsapp-session, so a restart connects again without a new QR.

const { Client, LocalAuth, MessageMedia } = whatsappWeb;

const SESSION_PATH = path.join(BACKEND_ROOT, '.whatsapp-session');
// Chrome leaves these in its profile when the backend was closed while it ran; the next start then fails
const STALE_CHROME_LOCK_FILES = ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile'];
const START_TIMEOUT_MS = 2 * 60 * 1000;
const QR_IMAGE_OPTIONS = { width: 260, margin: 2 };
// '--single-process' / '--no-zygote' stay out: on Windows WhatsApp Web then never shows the QR
const CHROME_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-accelerated-2d-canvas',
  '--no-first-run',
  '--disable-gpu',
];

let client = null;
let status = 'disconnected'; // disconnected | starting | qr | connecting | connected
let qrImage = null;
let number = null;
let lastError = null;
let watchdog = null;

const short = (error) =>
  String(error?.message || error || '')
    .split('\n')[0]
    .slice(0, 200);

// only these roles see the QR and link / unlink the company number (Settings > WhatsApp)
const LINK_ROLES = ['ADMIN', 'DIRECTOR'];
export const canLinkWhatsapp = (user) => (user?.roles || []).some((role) => LINK_ROLES.includes(role));

/** What Settings > WhatsApp shows: { enabled, status, qr, number, error }. */
export const whatsappState = () => ({
  enabled: appSetting('whatsappWeb'),
  status,
  qr: qrImage,
  number,
  error: lastError,
});

function reset(error = null) {
  status = 'disconnected';
  qrImage = null;
  number = null;
  lastError = error;
  client = null;
}

function removeStaleLocks() {
  for (const name of STALE_CHROME_LOCK_FILES) fs.rmSync(path.join(SESSION_PATH, 'session', name), { force: true });
}

function attach(one) {
  one.on('qr', async (text) => {
    if (client !== one) return;
    status = 'qr';
    lastError = null;
    qrImage = await qrcode.toDataURL(text, QR_IMAGE_OPTIONS).catch(() => null);
  });
  one.on('authenticated', () => {
    if (client !== one) return;
    status = 'connecting';
    qrImage = null;
  });
  one.on('auth_failure', () => {
    if (client === one) reset('The saved WhatsApp login was refused. Connect again and scan the new QR.');
  });
  one.on('ready', () => {
    if (client !== one) return;
    status = 'connected';
    lastError = null;
    number = one.info?.wid?.user || null;
    console.log(`[WhatsApp] connected as ${number || 'unknown'}`);
  });
  one.on('disconnected', (reason) => {
    if (client !== one) return;
    console.log(`[WhatsApp] disconnected: ${reason}`);
    reset(reason === 'LOGOUT' ? 'WhatsApp was logged out from the phone. Connect again.' : null);
  });
}

/** Opens WhatsApp Web; a QR comes when no login is saved. force: start again over a stuck start. */
export function connectWhatsapp({ force = false } = {}) {
  if (!appSetting('whatsappWeb')) throw new BadRequestError('WhatsApp is not switched on for this server.');
  if (client && !force) return whatsappState();
  if (client) {
    const old = client;
    client = null;
    old.destroy().catch(() => {});
  }
  removeStaleLocks();
  status = 'starting';
  lastError = null;
  const one = new Client({
    authStrategy: new LocalAuth({ dataPath: SESSION_PATH }),
    webVersionCache: { type: 'none' },
    puppeteer: { headless: true, args: CHROME_ARGS },
  });
  client = one;
  attach(one);
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (client !== one || !['starting', 'connecting'].includes(status)) return;
    one.destroy().catch(() => {});
    reset('WhatsApp did not open in 2 minutes. Check the internet and connect again.');
  }, START_TIMEOUT_MS);
  one.initialize().catch((error) => {
    console.error(`[WhatsApp] could not start: ${short(error)}`);
    if (client === one) reset(`WhatsApp could not start: ${short(error)}`);
  });
  return whatsappState();
}

/** Logs the company number out of this server (the phone shows the linked device gone) and closes Chrome. */
export async function disconnectWhatsapp() {
  const one = client;
  reset();
  if (one) {
    await one.logout().catch(() => {});
    await one.destroy().catch(() => {});
  }
  return whatsappState();
}

/** Starts by itself when a login is saved, so a server restart needs no new QR. */
export function startWhatsappIfSaved() {
  if (appSetting('whatsappWeb') && fs.existsSync(SESSION_PATH)) {
    try {
      connectWhatsapp();
    } catch (error) {
      console.error(`[WhatsApp] ${short(error)}`);
    }
  }
}

export async function stopWhatsapp() {
  const one = client;
  client = null;
  clearTimeout(watchdog);
  status = 'disconnected';
  qrImage = null;
  if (one) await one.destroy().catch(() => {});
}

/** 10 digits get India's 91; a number with its own country code stays. null when it cannot be a mobile no. */
export function whatsappIdOf(text) {
  let digits = String(text || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? `${digits}@c.us` : null;
}

/** Sends one file with a caption to a mobile no. */
export async function sendWhatsappDocument({ to, name, type, content, caption }) {
  if (!client || status !== 'connected')
    throw new ApiError(503, 'WhatsApp is not connected. Ask the admin to connect it (scan the QR).');
  const chatId = whatsappIdOf(to);
  if (!chatId) throw new BadRequestError('Type a 10-digit mobile no.');
  // a number without WhatsApp would "send" and nothing arrives
  const registered = await client.isRegisteredUser(chatId).catch(() => true);
  if (!registered) throw new BadRequestError(`${to} is not on WhatsApp.`);
  const media = new MessageMedia(type || 'application/pdf', Buffer.from(content).toString('base64'), name);
  try {
    await client.sendMessage(chatId, media, { caption: caption || '', sendMediaAsDocument: true });
  } catch (error) {
    console.error(`[WhatsApp] send failed: ${short(error)}`);
    throw new ApiError(502, 'WhatsApp did not send it. Please try again.');
  }
}
