import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

export function isPrivateIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  if (net.isIPv4(clean)) {
    const [a = 0, b = 0, c = 0] = clean.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, 192.0.2.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
    if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
    if (a >= 224) return true; // multicast & reserved
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // fc00::/7 (ULA)
    if (/^fe[89ab]/.test(clean)) return true; // fe80::/10 (link-local)
    if (clean.startsWith('ff')) return true; // ff00::/8 (multicast)
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) return isPrivateIp(mapped);
      const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (hexMatch?.[1] && hexMatch[2]) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateIp(ipv4);
      }
      return true;
    }
    return false;
  }
  return true;
}

export interface WebhookUrlValidationOptions {
  /** Allow HTTP URLs (e.g. local development). Defaults to false (HTTPS required). */
  allowHttp?: boolean;
}

export function validateWebhookUrl(
  rawUrl: string,
  options: WebhookUrlValidationOptions = {},
): { valid: true; url: URL } | { valid: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid URL format.' };
  }

  const allowHttp = options.allowHttp ?? false;
  if (parsed.protocol !== 'https:' && (!allowHttp || parsed.protocol !== 'http:')) {
    return { valid: false, reason: 'Webhook URL must use HTTPS.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal'
  ) {
    return { valid: false, reason: 'Private or internal hostnames are not permitted.' };
  }

  if (net.isIP(host) && isPrivateIp(host)) {
    return { valid: false, reason: 'Private or loopback IP addresses are not permitted.' };
  }

  return { valid: true, url: parsed };
}

export async function validateWebhookUrlWithDns(
  rawUrl: string,
  options: WebhookUrlValidationOptions & { lookupFn?: typeof dns.lookup } = {},
): Promise<{ valid: true; url: URL; pinnedIp: string; pinnedFamily: 4 | 6 } | { valid: false; reason: string }> {
  const basic = validateWebhookUrl(rawUrl, options);
  if (!basic.valid) return basic;

  const host = basic.url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const literalFamily = net.isIP(host);
  if (literalFamily === 4 || literalFamily === 6) {
    return { valid: true, url: basic.url, pinnedIp: host, pinnedFamily: literalFamily };
  }

  const lookupFn = options.lookupFn ?? dns.lookup;
  try {
    const records = await lookupFn(host, { all: true });
    if (!records || records.length === 0) {
      return { valid: false, reason: 'Webhook hostname could not be resolved.' };
    }
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        return { valid: false, reason: 'Webhook hostname resolves to a private or internal IP address.' };
      }
    }
    const first = records[0]!;
    const family: 4 | 6 = first.family === 6 ? 6 : 4;
    return { valid: true, url: basic.url, pinnedIp: first.address, pinnedFamily: family };
  } catch {
    return { valid: false, reason: 'Webhook hostname DNS resolution failed.' };
  }
}

export function signWebhookPayload(secret: string, timestampSeconds: string | number, payloadJson: string): string {
  if (!secret) throw new Error('Webhook secret must be non-empty.');
  const ts = String(timestampSeconds);
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${payloadJson}`).digest('hex');
  return `t=${ts},v1=${sig}`;
}

export interface VerifyWebhookSignatureOptions {
  secret: string;
  signatureHeader: string;
  payloadJson: string;
  /** Maximum age of timestamp in seconds. Defaults to 300 (5 minutes). */
  toleranceSeconds?: number;
  /** Current timestamp in milliseconds (for deterministic testing). */
  nowMs?: number;
}

export function verifyWebhookSignature(
  options: VerifyWebhookSignatureOptions,
): { valid: true; timestamp: number } | { valid: false; reason: string } {
  if (!options.secret) {
    return { valid: false, reason: 'Webhook secret is required.' };
  }
  const parts = options.signatureHeader.split(',').map((p) => p.trim());
  const tPart = parts.find((p) => p.startsWith('t='));
  const v1Part = parts.find((p) => p.startsWith('v1='));
  if (!tPart || !v1Part) {
    return { valid: false, reason: 'Malformed signature header.' };
  }

  const timestamp = Number(tPart.slice(2));
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return { valid: false, reason: 'Invalid signature timestamp.' };
  }

  const tolerance = options.toleranceSeconds ?? 300;
  const nowSeconds = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - timestamp) > tolerance) {
    return { valid: false, reason: 'Webhook signature timestamp outside tolerance window.' };
  }

  const providedHex = v1Part.slice(3);
  if (!/^[0-9a-f]{64}$/i.test(providedHex)) {
    return { valid: false, reason: 'Invalid v1 signature format.' };
  }

  const expectedHex = crypto
    .createHmac('sha256', options.secret)
    .update(`${timestamp}.${options.payloadJson}`)
    .digest('hex');

  const a = Buffer.from(providedHex.toLowerCase(), 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Webhook signature mismatch.' };
  }

  return { valid: true, timestamp };
}
