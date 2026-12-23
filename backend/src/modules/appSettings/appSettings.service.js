import { sql } from 'drizzle-orm';
import { BadRequestError } from '../../core/http/index.js';
import { execObjects } from '../masters/common.js';

// Company-wide switches, changed by an admin in Profile & Settings > Settings and kept in df_app_settings.
// A setting with no row yet falls back to its old backend/.env value, so a server that is set up by .env keeps working.
// Read them with appSetting(name): it answers from memory (loaded at start, refreshed on every change).

const bool = (text) => text === '1' || text === 'true';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const SETTINGS = Object.freeze({
  whatsappWeb: {
    key: 'whatsapp_web',
    envName: 'WHATSAPP_WEB',
    type: 'switch',
    group: 'WhatsApp',
    label: 'WhatsApp sending',
    hint: 'Send documents to agents from the company WhatsApp (linked by QR). Keep on for one server only.',
  },
  conversationSync: {
    key: 'conversation_sync',
    envName: 'CONVERSATION_SYNC',
    type: 'switch',
    group: 'E-mail',
    label: 'Read mailboxes for conversations',
    hint: "Copy the company mailboxes' new mails to the shipments (E-mail conversation). Keep on for one server only.",
  },
  conversationSyncMinutes: {
    key: 'conversation_sync_minutes',
    envName: 'CONVERSATION_SYNC_MINUTES',
    type: 'number',
    min: 2,
    max: 60,
    fallback: 10,
    group: 'E-mail',
    label: 'Read every (minutes)',
    hint: 'How often the mailboxes are read.',
  },
  conversationSyncDays: {
    key: 'conversation_sync_days',
    envName: 'CONVERSATION_SYNC_DAYS',
    type: 'number',
    min: 1,
    max: 365,
    fallback: 30,
    group: 'E-mail',
    label: 'First read goes back (days)',
    hint: 'Only for a mailbox read for the first time.',
  },
  mailImport: {
    key: 'mail_import',
    envName: 'MAIL_IMPORT',
    type: 'switch',
    group: 'Customs mail import',
    label: 'Make jobs from customs mails',
    hint: 'Read the CHA mailbox and save the BOE / SB mails as jobs. Keep on for one server only (the old app may do it too).',
  },
  mailImportFrom: {
    key: 'mail_import_from',
    envName: 'MAIL_IMPORT_FROM',
    type: 'date',
    group: 'Customs mail import',
    label: 'First run starts from',
    hint: 'Only for the very first run; empty = since the old app saved its last mail.',
  },
  dbSync: {
    key: 'db_sync',
    envName: 'DB_SYNC',
    type: 'switch',
    group: 'Old software data',
    label: 'Copy data from the old software',
    hint: 'One way, old to new. Entries made only here are replaced by the old data on the next copy.',
  },
  dbSyncMinutes: {
    key: 'db_sync_minutes',
    envName: 'DB_SYNC_MINUTES',
    type: 'number',
    min: 15,
    max: 1440,
    fallback: 60,
    group: 'Old software data',
    label: 'Copy every (minutes)',
    hint: 'The first copy starts one minute after the server.',
  },
});

const valueOf = (def, text) => {
  if (def.type === 'switch') return bool(String(text ?? ''));
  if (def.type === 'number') {
    const number = Number(text);
    return Number.isFinite(number) && text !== '' && text !== undefined
      ? Math.min(def.max, Math.max(def.min, Math.round(number)))
      : def.fallback;
  }
  return DATE.test(String(text || '')) ? String(text) : '';
};

let saved = new Map(); // setting_key -> { value, updatedAt, updatedBy }
const listeners = new Set();
const statuses = new Map(); // setting name -> how its last run went, shown under the setting

export const setSettingStatus = (name, text) => statuses.set(name, text);

/** The value now: the saved one, else the .env one, else the default. */
export function appSetting(name) {
  const def = SETTINGS[name];
  const row = saved.get(def.key);
  return valueOf(def, row ? row.value : process.env[def.envName]);
}

/** Reads df_app_settings into memory. Before the table exists every setting uses .env. */
export async function loadAppSettings() {
  try {
    const rows = await execObjects(sql`
      SELECT setting_key AS settingKey, value, updated_by AS updatedBy,
        CONVERT(VARCHAR(19), updated_at, 126) AS updatedAt
      FROM dbo.df_app_settings`);
    saved = new Map(rows.map((row) => [row.settingKey, row]));
    return true;
  } catch {
    return false;
  }
}

/** fn(changedNames) after an admin saves settings: start / stop what was switched. */
export const onAppSettingsChange = (fn) => listeners.add(fn);

/** For Settings: every setting with its value, where it comes from and the text to show. */
export async function listAppSettings() {
  const ready = await loadAppSettings();
  return {
    ready,
    settings: Object.entries(SETTINGS).map(([name, def]) => ({
      name,
      type: def.type,
      group: def.group,
      label: def.label,
      hint: def.hint,
      status: statuses.get(name) || null,
      min: def.min,
      max: def.max,
      value: appSetting(name),
      source: saved.has(def.key) ? 'settings' : process.env[def.envName] !== undefined ? 'env' : 'default',
      updatedAt: saved.get(def.key)?.updatedAt ? `${saved.get(def.key).updatedAt}Z` : null,
    })),
  };
}

const textOf = (def, value) => {
  if (def.type === 'switch') return value ? '1' : '0';
  if (def.type === 'number') {
    const number = Number(value);
    if (!Number.isInteger(number) || number < def.min || number > def.max)
      throw new BadRequestError(`${def.label}: type a number from ${def.min} to ${def.max}`);
    return String(number);
  }
  const text = String(value || '').trim();
  if (text && !DATE.test(text)) throw new BadRequestError(`${def.label}: pick a date`);
  return text;
};

/** Saves { name: value } and tells the listeners which ones changed. */
export async function saveAppSettings(values, userId) {
  if (!(await loadAppSettings())) throw new BadRequestError('Settings are not set up on this server yet.');
  const changed = [];
  for (const [name, value] of Object.entries(values)) {
    const def = SETTINGS[name];
    if (!def) throw new BadRequestError(`Unknown setting: ${name}`);
    const text = textOf(def, value);
    if (valueOf(def, text) === appSetting(name) && saved.has(def.key)) continue;
    await execObjects(sql`
      IF EXISTS (SELECT 1 FROM dbo.df_app_settings WHERE setting_key = ${def.key})
        UPDATE dbo.df_app_settings SET value = ${text}, updated_by = ${userId}, updated_at = SYSUTCDATETIME()
        WHERE setting_key = ${def.key}
      ELSE
        INSERT INTO dbo.df_app_settings (setting_key, value, updated_by, updated_at)
        VALUES (${def.key}, ${text}, ${userId}, SYSUTCDATETIME())`);
    changed.push(name);
  }
  await loadAppSettings();
  if (changed.length) {
    console.log(`[Settings] user ${userId} changed ${changed.join(', ')}`);
    for (const fn of listeners)
      await Promise.resolve(fn(changed)).catch((error) => console.error(`[Settings] ${error.message}`));
  }
  return listAppSettings();
}
