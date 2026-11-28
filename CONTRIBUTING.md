# Contributing to OpenBird Open Source

Thank you for your interest in contributing to `openbird-oss`!

## Development Workflow

1. Fork the repository and create a feature branch from `main`.
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Make your changes in the relevant `packages/*` directory.
4. Add or update unit tests in `packages/<name>/tests/`.
5. Run the full verification suite before opening a pull request:
   ```bash
   pnpm verify
   ```

## Standards

- **TypeScript**: Strict mode is enabled across all packages.
- **No Secrets**: Never commit `.env` files, API keys, tokens, private keys, or real customer data.
- **Independence**: Packages must remain runnable and testable without access to private OpenBird production services.
- **Documentation**: Update the package README and `CHANGELOG.md` when adding or changing public APIs.

## Commit & Versioning Conventions

- Use clear, imperative commit messages (e.g., `feat(ai-sdk): add custom retry predicate`).
- Packages follow Semantic Versioning (`MAJOR.MINOR.PATCH`).
