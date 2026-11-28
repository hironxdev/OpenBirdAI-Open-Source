import { SignJWT, generateKeyPair } from 'jose';
import { describe, expect, it } from 'vitest';
import {
  OidcValidationError,
  buildAuthorizationUrl,
  buildTotpOtpAuthUri,
  decryptAesGcm,
  encryptAesGcm,
  generatePkcePair,
  generateRecoveryCodes,
  generateTotpSecret,
  generateTotpToken,
  sanitizeInternalRedirect,
  verifyOidcIdToken,
  verifyTotp,
} from '../src/index.js';

describe('@openbird/identity-utils', () => {
  it('generates PKCE pairs and authorization URLs', () => {
    const pkce = generatePkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(pkce.codeChallenge.length).toBeGreaterThanOrEqual(40);

    const url = new URL(
      buildAuthorizationUrl({
        config: {
          issuer: 'https://auth.example.com',
          clientId: 'client_123',
          redirectUri: 'https://app.example.com/callback',
        },
        state: 'state_abc',
        nonce: 'nonce_xyz',
        codeChallenge: pkce.codeChallenge,
      }),
    );
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('client_id')).toBe('client_123');
  });

  it('verifies OIDC ID tokens and rejects mismatched claims', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const token = await new SignJWT({
      email: 'dev@example.com',
      email_verified: true,
      nonce: 'nonce_1',
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://auth.example.com')
      .setAudience('client_123')
      .setSubject('user_42')
      .setExpirationTime('5m')
      .sign(privateKey);

    const claims = await verifyOidcIdToken(token, publicKey, {
      issuer: 'https://auth.example.com',
      audience: 'client_123',
      nonce: 'nonce_1',
    });
    expect(claims.sub).toBe('user_42');
    expect(claims.email).toBe('dev@example.com');

    await expect(
      verifyOidcIdToken(token, publicKey, {
        issuer: 'https://wrong.example.com',
        audience: 'client_123',
      }),
    ).rejects.toBeInstanceOf(OidcValidationError);
  });

  it('sanitizes internal redirects against open-redirect vectors', () => {
    expect(sanitizeInternalRedirect('/dashboard?tab=keys')).toBe('/dashboard?tab=keys');
    expect(sanitizeInternalRedirect('//evil.example.com', '/home')).toBe('/home');
    expect(sanitizeInternalRedirect('https://evil.example.com', '/home')).toBe('/home');
    expect(sanitizeInternalRedirect('/%2f/evil.example.com', '/home')).toBe('/home');
  });

  it('generates and verifies RFC 6238 TOTP codes and recovery codes', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const token = generateTotpToken(secret, now);
    expect(token).toMatch(/^\d{6}$/);
    expect(verifyTotp(secret, token, { timestampMs: now }).valid).toBe(true);
    expect(verifyTotp(secret, '000000', { timestampMs: now, window: 0 }).valid).toBe(false);
    expect(buildTotpOtpAuthUri('user@example.com', secret)).toContain('otpauth://totp/');
    expect(generateRecoveryCodes(4)).toHaveLength(4);
  });

  it('encrypts and decrypts secrets with AES-256-GCM', () => {
    const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const encrypted = encryptAesGcm('sensitive-token', key);
    expect(decryptAesGcm(encrypted, key)).toBe('sensitive-token');
    expect(decryptAesGcm(encrypted, 'wrong-key')).toBeNull();
  });
});
