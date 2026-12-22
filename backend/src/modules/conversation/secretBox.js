import crypto from 'node:crypto';

// Encrypts the mailbox app passwords kept in df_conversation_mailbox (AES-256-GCM).
// Key: MAILBOX_SECRET_KEY in backend/.env, else JWT_SECRET. Changing that key means the saved passwords must be
// typed again, so set MAILBOX_SECRET_KEY once and keep it.
const key = () =>
  crypto
    .createHash('sha256')
    .update(`docuflow-mailbox:${process.env.MAILBOX_SECRET_KEY || process.env.JWT_SECRET}`)
    .digest();

export function encryptSecret(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64')).join('.');
}

/** null when it cannot be read (the key changed): the admin types the password again. */
export function decryptSecret(stored) {
  try {
    const [iv, tag, data] = String(stored)
      .split('.')
      .map((part) => Buffer.from(part, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
