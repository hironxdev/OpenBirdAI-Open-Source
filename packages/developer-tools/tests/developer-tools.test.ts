import { describe, expect, it } from 'vitest';
import {
  SlidingWindowRateLimiter,
  generateApiKey,
  hashApiKey,
  isPrivateIp,
  isValidApiKeyFormat,
  normalizeIpCandidate,
  signWebhookPayload,
  validateWebhookUrl,
  validateWebhookUrlWithDns,
  verifyApiKeyHash,
  verifyWebhookSignature,
} from '../src/index.js';

describe('@openbird/developer-tools', () => {
  it('detects private and reserved IP addresses', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('10.0.0.1')).toBe(true);
    expect(isPrivateIp('169.254.169.254')).toBe(true);
    expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('::ffff:192.168.1.1')).toBe(true);
    expect(isPrivateIp('93.184.216.34')).toBe(false);
  });

  it('validates webhook URLs and blocks SSRF DNS targets', async () => {
    expect(validateWebhookUrl('https://localhost/hook').valid).toBe(false);
    expect(validateWebhookUrl('http://example.com/hook').valid).toBe(false);
    expect(validateWebhookUrl('https://webhooks.example.com/events').valid).toBe(true);

    const ssrfDns = await validateWebhookUrlWithDns('https://evil.example.com/hook', {
      lookupFn: (async () => [{ address: '169.254.169.254', family: 4 }]) as never,
    });
    expect(ssrfDns.valid).toBe(false);

    const publicDns = await validateWebhookUrlWithDns('https://hooks.example.com/hook', {
      lookupFn: (async () => [{ address: '93.184.216.34', family: 4 }]) as never,
    });
    expect(publicDns.valid).toBe(true);
  });

  it('signs and verifies webhook payloads with replay protection', () => {
    const secret = 'whsec_test_secret_1234567890';
    const payload = JSON.stringify({ id: 'evt_1', type: 'ping' });
    const nowMs = 1_700_000_000_000;
    const ts = Math.floor(nowMs / 1000);
    const header = signWebhookPayload(secret, ts, payload);

    expect(verifyWebhookSignature({ secret, signatureHeader: header, payloadJson: payload, nowMs }).valid).toBe(true);
    expect(
      verifyWebhookSignature({
        secret,
        signatureHeader: header,
        payloadJson: '{"tampered":true}',
        nowMs,
      }).valid,
    ).toBe(false);
    expect(
      verifyWebhookSignature({
        secret,
        signatureHeader: header,
        payloadJson: payload,
        nowMs: nowMs + 600_000,
      }).valid,
    ).toBe(false);
  });

  it('generates and verifies HMAC-SHA256 API keys', () => {
    const pepper = 'test-pepper-at-least-16-chars';
    const generated = generateApiKey({ pepper, environment: 'test', keyType: 'secret' });
    expect(isValidApiKeyFormat(generated.rawKey)).toBe(true);
    expect(verifyApiKeyHash(generated.rawKey, generated.keyHash, pepper)).toBe(true);
    expect(verifyApiKeyHash('ob_test_sk_00000000_wrong', generated.keyHash, pepper)).toBe(false);
    expect(() => hashApiKey('abc', 'short')).toThrow();
  });

  it('normalizes IPs and enforces sliding-window rate limits', () => {
    expect(normalizeIpCandidate('::ffff:203.0.113.5')).toBe('203.0.113.5');
    const limiter = new SlidingWindowRateLimiter();
    const cfg = { maxRequests: 2, windowMs: 1000 };
    expect(limiter.check('user:1', cfg, 1000).allowed).toBe(true);
    expect(limiter.check('user:1', cfg, 1100).allowed).toBe(true);
    const blocked = limiter.check('user:1', cfg, 1200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);
    expect(limiter.check('user:1', cfg, 2500).allowed).toBe(true);
  });
});
