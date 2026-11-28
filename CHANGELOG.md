# Changelog

All notable changes to `openbird-oss` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and packages adhere to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial monorepo structure with `pnpm` workspaces and TypeScript `NodeNext` configuration.
- `@openbird/ai-sdk`: Provider-independent `AIProvider`, `OpenAICompatibleProvider`, `OpenBirdGatewayClient`, `ModelCapabilityRegistry`, typed error classification, retries, and SSE stream parser.
- `@openbird/memory-kit`: Scoped memory types, fail-closed `resolveMemoryScope`, profile section classification, secret-rejection guards, and `MemoryService` with `InMemoryStoreAdapter`.
- `@openbird/developer-tools`: SSRF-safe webhook URL & DNS validation, HMAC-SHA256 webhook signing/verification, API key generation/hashing, and `SlidingWindowRateLimiter`.
- `@openbird/cloud-storage`: `StorageProvider` interface, `MemoryStorageProvider`, `S3CompatibleStorageProvider`, magic-byte upload validation, filename sanitization, and rolling-window quota calculation.
- `@openbird/identity-utils`: OIDC + PKCE helpers, `jose` ID token verification, open-redirect sanitization, RFC 6238 TOTP, and AES-256-GCM encryption helpers.
- Runnable examples under `examples/` and Vitest test suites across all five packages.
