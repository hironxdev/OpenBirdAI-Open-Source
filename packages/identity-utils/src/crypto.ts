import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

/**
 * Normalizes a 64-char hex string or arbitrary passphrase into a 32-byte AES-256 key.
 */
export function deriveAes256Key(keyOrPassphrase: string | Buffer): Buffer {
  if (Buffer.isBuffer(keyOrPassphrase)) {
    if (keyOrPassphrase.length !== 32) {
      throw new Error('AES-256 key Buffer must be exactly 32 bytes.');
    }
    return keyOrPassphrase;
  }
  const trimmed = keyOrPassphrase.trim();
  if (!trimmed) {
    throw new Error('Encryption key or passphrase must not be empty.');
  }
  return /^[0-9a-f]{64}$/i.test(trimmed)
    ? Buffer.from(trimmed, 'hex')
    : crypto.createHash('sha256').update(trimmed, 'utf8').digest();
}

export function encryptAesGcm(plaintext: string, keyOrPassphrase: string | Buffer): string {
  const key = deriveAes256Key(keyOrPassphrase);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptAesGcm(payload: string, keyOrPassphrase: string | Buffer): string | null {
  try {
    const parts = payload.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const key = deriveAes256Key(keyOrPassphrase);
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64url')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}
