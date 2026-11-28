import crypto from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let result = '';
  for (let i = 0; i < bits.length; i += 5) {
    result += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  }
  return result;
}

function decodeBase32(input: string): Buffer {
  const clean = input.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase();
  const bits = clean
    .split('')
    .map((c) => {
      const idx = BASE32.indexOf(c);
      if (idx === -1) throw new Error('Invalid Base32 character in TOTP secret.');
      return idx.toString(2).padStart(5, '0');
    })
    .join('');
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function computeHotp(key: Buffer, counter: number): string {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', key).update(buffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const code =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function generateTotpToken(secret: string, timestampMs = Date.now(), periodSeconds = 30): string {
  const counter = Math.floor(timestampMs / (periodSeconds * 1000));
  return computeHotp(decodeBase32(secret), counter);
}

export function verifyTotp(
  secret: string,
  code: string,
  options: { timestampMs?: number; periodSeconds?: number; window?: number } = {},
): { valid: boolean; step?: number } {
  if (!/^\d{6}$/.test(code)) return { valid: false };
  const timestampMs = options.timestampMs ?? Date.now();
  const periodSeconds = options.periodSeconds ?? 30;
  const window = Math.max(0, options.window ?? 1);
  const counter = Math.floor(timestampMs / (periodSeconds * 1000));
  const key = decodeBase32(secret);

  for (let offset = -window; offset <= window; offset++) {
    const step = counter + offset;
    const expected = computeHotp(key, step);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code))) {
      return { valid: true, step };
    }
  }
  return { valid: false };
}

export function buildTotpOtpAuthUri(accountName: string, secret: string, issuer = 'OpenBird'): string {
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}
