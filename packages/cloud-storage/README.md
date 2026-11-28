# `@openbird/cloud-storage`

Storage-provider abstractions, magic-byte upload validation, filename sanitization, rolling-window quota calculation, and S3/R2 & in-memory adapters.

## Features

- **`StorageProvider` interface**: Unified contract for presigned upload/download, completion, listing, deletion, and quota accounting.
- **`MemoryStorageProvider`**: Zero-dependency in-memory adapter for local development and automated testing.
- **`S3CompatibleStorageProvider`**: Configurable adapter for AWS S3, Cloudflare R2, MinIO, and other S3-compatible object stores.
- **Upload Security**: `validateUpload`, `detectImageMime`, `sanitizeFilename`, and `calculateRollingQuota`.
