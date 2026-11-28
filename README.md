# OpenBird Open Source (`openbird-oss`)

An open-source ecosystem of reusable, independently usable TypeScript libraries for AI provider abstraction, scoped memory management, developer platform security, cloud storage adapters, and standards-based identity utilities.

> **Licensing Status:** Pending explicit owner approval (Apache-2.0 recommended). See [LICENSING.md](./LICENSING.md) for details.

## Why OpenBird Open Source Exists

The OpenBird platform spans AI orchestration, a developer API hub, cloud device/storage infrastructure, and an OIDC identity center. Rather than keeping foundational infrastructure patterns locked inside private production apps, `openbird-oss` extracts and refactors the non-proprietary, standards-based building blocks so external developers can install, test, extend, and contribute to them independently.

### Public Open-Source vs. Proprietary OpenBird Infrastructure

| Layer | `openbird-oss` (Public) | OpenBird Production (Private) |
| --- | --- | --- |
| AI SDK | Provider-independent `AIProvider`, `OpenAICompatibleProvider`, typed error classification, retries, SSE parsing | Internal model routing, credit/billing engines, private key pools |
| Memory Kit | Scoped memory types, fail-closed `resolveMemoryScope`, secret-rejection guards, `MemoryStoreAdapter` | OpenbirdAI Memory Engine V2 extraction pipelines & production DB layouts |
| Developer Tools | Webhook HMAC signing/verification, SSRF-safe DNS/URL validation, API key hashing, sliding-window rate limiter | Developer dashboard, admin approval workflows, internal quota stores |
| Cloud Storage | `StorageProvider` abstraction, `MemoryStorageProvider`, `S3CompatibleStorageProvider`, magic-byte validation | Private R2 buckets, account sync, internal entitlement checks |
| Identity Utils | OIDC + PKCE helpers, JWKS ID token verification, open-redirect sanitization, RFC 6238 TOTP, AES-256-GCM | Account Center OIDC server, user/session repositories, production keys |

## Packages

| Package | Description | Path |
| --- | --- | --- |
| `@openbird/ai-sdk` | Provider-independent AI SDK, error taxonomy, retries, SSE parser, gateway client | [packages/ai-sdk](./packages/ai-sdk) |
| `@openbird/memory-kit` | Scoped memory abstractions, fail-closed scope resolver, secret-rejection guards | [packages/memory-kit](./packages/memory-kit) |
| `@openbird/developer-tools` | Webhook HMAC signing/verification, SSRF-safe DNS validation, API keys, rate limiter | [packages/developer-tools](./packages/developer-tools) |
| `@openbird/cloud-storage` | `StorageProvider` abstraction, S3/R2 & in-memory adapters, upload validation | [packages/cloud-storage](./packages/cloud-storage) |
| `@openbird/identity-utils` | OIDC + PKCE, `jose` ID token verification, redirect sanitization, TOTP, AES-256-GCM | [packages/identity-utils](./packages/identity-utils) |

## Examples

Runnable examples that require zero production credentials:

- [`examples/basic-ai-app`](./examples/basic-ai-app)
- [`examples/memory-integration`](./examples/memory-integration)
- [`examples/storage-integration`](./examples/storage-integration)

## Development Setup

Requirements: Node.js `>= 20.11.0` and `pnpm`.

```bash
pnpm install
pnpm verify
```

`pnpm verify` runs ESLint, TypeScript type-checking across all packages and examples, package builds, and the Vitest suite.

## Documentation & Community

- [Architecture Overview](./docs/architecture/ECOSYSTEM_OVERVIEW.md)
- [Source Provenance](./docs/SOURCE_PROVENANCE.md)
- [Contributing Guidelines](./CONTRIBUTING.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security Policy](./SECURITY.md)
- [Governance](./GOVERNANCE.md)
- [Support](./SUPPORT.md)
- [Changelog](./CHANGELOG.md)
