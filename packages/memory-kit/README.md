# `@openbird/memory-kit`

Structured memory abstractions, fail-closed scope isolation, profile section classification, secret-rejection guards, and pluggable storage adapters.

## Features

- **Fail-closed `resolveMemoryScope`**: Enforces `ACCOUNT`, `WORKSPACE`, `PROJECT`, `CONVERSATION`, and `DEVICE` boundaries without silently broadening scopes.
- **Secret-rejection guard**: `containsSensitiveSecret` / `assertSafeMemoryContent` blocks accidental persistence of API keys, private keys, or connection strings.
- **Profile classification & grouping**: `classifyProfileSection` and `groupMemoriesIntoProfile` organize account memories into structured sections.
- **Pluggable persistence**: `MemoryService` with `MemoryStoreAdapter` interface and built-in `InMemoryStoreAdapter` supporting optimistic version concurrency.
