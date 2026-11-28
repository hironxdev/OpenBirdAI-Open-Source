import crypto from 'node:crypto';

export type ApiKeyEnvironment = 'test' | 'live';
export type ApiKeyType = 'secret' | 'publishable';

export interface GeneratedApiKey {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
}

export function hashApiKey(rawKey: string, pepper: string): string {
  if (!pepper || pepper.length < 16) {
    throw new Error('hashApiKey requires an explicit pepper of at least 16 characters.');
  }
  return crypto.createHmac('sha256', pepper).update(rawKey).digest('hex');
}

export function verifyApiKeyHash(rawKey: string, expectedHashHex: string, pepper: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(expectedHashHex)) return false;
  const computed = hashApiKey(rawKey, pepper);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(expectedHashHex.toLowerCase(), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function generateApiKey(options: {
  pepper: string;
  namespace?: string;
  environment?: ApiKeyEnvironment;
  keyType?: ApiKeyType;
}): GeneratedApiKey {
  const ns = (options.namespace ?? 'ob').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'ob';
  const envTag = options.environment === 'live' ? 'live' : 'test';
  const typeTag = options.keyType === 'publishable' ? 'pub' : 'sk';
  const idPart = crypto.randomBytes(4).toString('hex');
  const secretPart = crypto.randomBytes(24).toString('base64url');
  const keyPrefix = `${ns}_${envTag}_${typeTag}_${idPart}`;
  const rawKey = `${keyPrefix}_${secretPart}`;
  const keyHash = hashApiKey(rawKey, options.pepper);
  return { rawKey, keyPrefix, keyHash };
}

export function isValidApiKeyFormat(rawKey: string, namespace = 'ob'): boolean {
  const escapedNs = namespace.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escapedNs}_(live|test)_(sk|pub)_[0-9a-f]{8}_[A-Za-z0-9_-]{24,}$`);
  return pattern.test(rawKey.trim());
}
