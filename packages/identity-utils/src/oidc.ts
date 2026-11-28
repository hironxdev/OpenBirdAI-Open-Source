import crypto from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

export interface OidcClientConfig {
  issuer: string;
  clientId: string;
  redirectUri: string;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  userinfoEndpoint?: string;
  jwksUri?: string;
}

export interface VerifiedIdTokenClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string | null;
  sid?: string;
}

export type OidcErrorCode =
  | 'INVALID_TOKEN'
  | 'EXPIRED_TOKEN'
  | 'INVALID_ISSUER'
  | 'INVALID_AUDIENCE'
  | 'TOKEN_EXCHANGE_FAILED';

export class OidcValidationError extends Error {
  readonly code: OidcErrorCode;

  constructor(code: OidcErrorCode, message: string) {
    super(message);
    this.name = 'OidcValidationError';
    this.code = code;
  }
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function generateOidcToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function buildAuthorizationUrl(params: {
  config: OidcClientConfig;
  state: string;
  nonce: string;
  codeChallenge: string;
  scope?: string;
}): string {
  const issuer = params.config.issuer.replace(/\/+$/, '');
  const endpoint = params.config.authorizationEndpoint ?? `${issuer}/authorize`;
  const url = new URL(endpoint);
  url.searchParams.set('client_id', params.config.clientId);
  url.searchParams.set('redirect_uri', params.config.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', params.scope ?? 'openid email profile');
  url.searchParams.set('state', params.state);
  url.searchParams.set('nonce', params.nonce);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

function extractClaims(payload: JWTPayload, expectedNonce?: string): VerifiedIdTokenClaims {
  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new OidcValidationError('INVALID_TOKEN', 'OIDC nonce mismatch.');
  }
  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  if (!sub) {
    throw new OidcValidationError('INVALID_TOKEN', 'OIDC ID token missing required subject claim.');
  }
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  return {
    sub,
    email,
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : null,
    sid: typeof payload.sid === 'string' ? payload.sid : undefined,
  };
}

export async function verifyOidcIdToken(
  idToken: string,
  jwksOrKey: ReturnType<typeof createRemoteJWKSet> | Parameters<typeof jwtVerify>[1],
  expected: { issuer: string; audience: string; nonce?: string },
): Promise<VerifiedIdTokenClaims> {
  try {
    const { payload } = await jwtVerify(idToken, jwksOrKey as Parameters<typeof jwtVerify>[1], {
      issuer: expected.issuer,
      audience: expected.audience,
    });
    return extractClaims(payload, expected.nonce);
  } catch (err) {
    if (err instanceof OidcValidationError) throw err;
    const record = err as { code?: string; claim?: string } | null;
    if (record?.code === 'ERR_JWT_EXPIRED' || record?.claim === 'exp') {
      throw new OidcValidationError('EXPIRED_TOKEN', 'OIDC ID token has expired.');
    }
    if (record?.claim === 'iss') {
      throw new OidcValidationError('INVALID_ISSUER', 'OIDC ID token issuer mismatch.');
    }
    if (record?.claim === 'aud') {
      throw new OidcValidationError('INVALID_AUDIENCE', 'OIDC ID token audience mismatch.');
    }
    throw new OidcValidationError('INVALID_TOKEN', 'OIDC ID token verification failed.');
  }
}

export { createRemoteJWKSet };
