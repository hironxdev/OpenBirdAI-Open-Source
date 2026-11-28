# `@openbird/developer-tools`

Security-first developer platform utilities:

- **Webhook Security**: HMAC-SHA256 signing & constant-time verification with replay window enforcement (`signWebhookPayload`, `verifyWebhookSignature`), plus SSRF-safe URL & DNS validation (`validateWebhookUrl`, `validateWebhookUrlWithDns`, `isPrivateIp`).
- **API Key Utilities**: CSPRNG key generation (`generateApiKey`), explicit-pepper HMAC-SHA256 hashing (`hashApiKey`), and constant-time verification (`verifyApiKeyHash`).
- **Rate Limiting**: `SlidingWindowRateLimiter` and `normalizeIpCandidate`.
