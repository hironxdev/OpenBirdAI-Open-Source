# Ecosystem Architecture Overview

`openbird-oss` is derived from an architectural audit of four private OpenBird production workspaces:

1. **`OpenbirdAI` (`ai.openbird.site`)**: Core AI orchestration, multi-provider adapters, Memory Engine V2, attachment policies, and agent runtime.
2. **`developer.openbird.site` (`openbird-developer-hub`)**: Developer portal, API key management, gateway routing, webhook delivery, and client SDKs.
3. **`cloud.openbird.site` (`openbird-cloud`)**: Connected-device registry, Cloudflare R2 storage, Cloud Memory sync, and release management.
4. **`account.openbird.site` (`openbird-identity`)**: Central OIDC Identity Provider, TOTP/WebAuthn MFA, and session security.

## Separation Boundary

`openbird-oss` extracts only the **pure, standards-based, provider-independent** abstractions and utilities from these four applications:

- All database couplings (MongoDB, Prisma) are replaced with clean TypeScript interfaces (`MemoryStoreAdapter`, `StorageProvider`) and in-memory reference implementations (`InMemoryStoreAdapter`, `MemoryStorageProvider`).
- All environment-specific secret fallbacks are removed; cryptographic functions require explicit key/pepper arguments.
- All endpoints (`baseUrl`, `issuer`, `endpoint`) are caller-configured.
