# `@openbird/identity-utils`

Standards-based identity and security primitives:

- **OIDC + PKCE**: `generatePkcePair`, `buildAuthorizationUrl`, and `verifyOidcIdToken` (powered by `jose`).
- **Open-Redirect Protection**: `sanitizeInternalRedirect` and `isSafeInternalPath`.
- **RFC 6238 TOTP**: `generateTotpSecret`, `generateTotpToken`, `verifyTotp`, `buildTotpOtpAuthUri`, and `generateRecoveryCodes`.
- **Authenticated Encryption**: `encryptAesGcm` and `decryptAesGcm` with explicit key/passphrase input.
