# 🕊️ OpenBird Open Source

**Building open technology for the next generation of AI applications.**

OpenBird Open Source is the community-driven open-source ecosystem of **OpenBird Solutions**. It brings together reusable developer tools, AI infrastructure components, memory utilities, cloud integrations, and software engineering resources.

Our mission is to make useful technology accessible to developers, encourage collaboration, and build tools that help people create better software.

<p align="center">
  <a href="https://ai.openbird.site">OpenbirdAI</a> ·
  <a href="https://account.openbird.site">Account</a> ·
  <a href="https://developer.openbird.site">Developer</a> ·
  <a href="https://cloud.openbird.site">Cloud</a> ·
  <a href="https://help.openbird.site">Help Center</a>
</p>

---

## 🌍 About OpenBird

OpenBird Solutions is building an interconnected technology ecosystem focused on artificial intelligence, software development, cloud infrastructure, and digital productivity.

We believe powerful technology should be easier to access, integrate, understand, and improve.

**OpenBird Open Source** is our contribution to that vision.

We aim to develop independent, reusable, well-documented software that developers can use in their own projects without depending on OpenBird's proprietary production infrastructure.

---

## 🚀 Explore the OpenBird Ecosystem

Discover the products and platforms that make up the wider OpenBird ecosystem.

| Platform | Description | Website |
| --- | --- | --- |
| **OpenbirdAI** | AI intelligence workspace for businesses, creators, connected data, content, and workflows. | [ai.openbird.site](https://ai.openbird.site) |
| **OpenBird Account** | Centralized account and authentication experience across OpenBird services. | [account.openbird.site](https://account.openbird.site) |
| **OpenBird Developer** | Developer platform and resources for building with OpenBird technologies. | [developer.openbird.site](https://developer.openbird.site) |
| **OpenBird Cloud** | Cloud infrastructure, storage, and connected platform services. | [cloud.openbird.site](https://cloud.openbird.site) |
| **OpenBird Help Center** | Documentation, product guides, and support resources. | [help.openbird.site](https://help.openbird.site) |

### 🧠 OpenbirdAI
https://ai.openbird.site  
An AI-powered intelligence workspace designed to bring business information, connected platforms, workspace context, and intelligent workflows together.

### 🔐 OpenBird Account
https://account.openbird.site  
The centralized identity experience intended to connect users across the OpenBird ecosystem.

### 💻 OpenBird Developer
https://developer.openbird.site  
A developer-focused platform for accessing OpenBird development resources and integrations.

### ☁️ OpenBird Cloud
https://cloud.openbird.site  
The cloud platform supporting storage, data infrastructure, and connected OpenBird services.

### 📚 OpenBird Help Center
https://help.openbird.site  
A central destination for documentation, guides, troubleshooting, and product information.

---

## 🛠️ What We Build

OpenBird Open Source focuses on developing reusable technologies in several areas.

| Area | Focus | Package |
| --- | --- | --- |
| **AI Development** | AI SDKs, provider integrations, and developer utilities | [`@openbird/ai-sdk`](./packages/ai-sdk) |
| **Memory Infrastructure** | Reusable memory abstractions, storage interfaces, and retrieval utilities | [`@openbird/memory-kit`](./packages/memory-kit) |
| **Developer Tools** | APIs, TypeScript libraries, validation, and automation | [`@openbird/developer-tools`](./packages/developer-tools) |
| **Cloud Technologies** | Storage adapters, file utilities, and integration libraries | [`@openbird/cloud-storage`](./packages/cloud-storage) |
| **Identity & Security** | Standards-based authentication integrations and security utilities | [`@openbird/identity-utils`](./packages/identity-utils) |
| **Documentation** | Developer guides, examples, and technical resources | [`docs/`](./docs) |

> These are development areas, not claims that every planned capability is already complete. See each package and [CHANGELOG.md](./CHANGELOG.md) for current implementation and release status.

---

## 📦 Repository Structure

The project is organized as a modular `pnpm` TypeScript monorepo:

```text
openbird-oss/
│
├── packages/
│   ├── ai-sdk/
│   ├── memory-kit/
│   ├── developer-tools/
│   ├── cloud-storage/
│   └── identity-utils/
│
├── examples/
│   ├── basic-ai-app/
│   ├── memory-integration/
│   └── storage-integration/
│
├── docs/
│   ├── architecture/
│   └── SOURCE_PROVENANCE.md
│
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/
│
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── SUPPORT.md
├── GOVERNANCE.md
├── CHANGELOG.md
├── LICENSE
└── README.md
```

The actual package structure will evolve according to implemented and maintained functionality.

---

## ⚡ Quick Start

Requirements: Node.js `>= 20.11.0` and `pnpm`.

```bash
pnpm install
pnpm verify
```

`pnpm verify` runs ESLint, builds all packages, runs `tsc --noEmit` across packages and examples, and executes the Vitest test suite.

---

## 🎯 Our Principles

- **Open Technology**: Build reusable software that developers can inspect, understand, and extend.
- **Developer First**: Prioritize clear APIs, excellent documentation, predictable behavior, and straightforward integration.
- **Security by Design**: Protect credentials, user information, production infrastructure, and sensitive data.
- **Real Engineering**: Prioritize reliable implementations, meaningful testing, maintainable architecture, and transparent technical decisions.
- **Community Driven**: Encourage developers to participate, report issues, share ideas, and contribute improvements.
- **Independent by Design**: Open-source packages work independently and do not require access to private OpenBird production systems.

---

## 🤝 Contributing

We welcome developers, engineers, students, and open-source enthusiasts who want to help improve the ecosystem.

You can contribute through:
- Reporting bugs and proposing improvements.
- Submitting pull requests.
- Improving documentation.
- Creating examples and tutorials.
- Reviewing code and suggesting architectural improvements.
- Helping improve testing, performance, and security.

Before contributing, please read our [Contribution Guidelines](./CONTRIBUTING.md) and follow our [Code of Conduct](./CODE_OF_CONDUCT.md).

---

## 🔒 Security

Security is a fundamental part of our engineering philosophy.

If you discover a security vulnerability, please report it responsibly instead of publishing exploit details in a public issue. See [SECURITY.md](./SECURITY.md) for reporting instructions.

Never submit API keys, passwords, access tokens, private certificates, or confidential information.

---

## 🗺️ Roadmap

Our long-term direction includes:
- [x] Establish the OpenBird Open Source foundation.
- [x] Publish initial TypeScript packages (`@openbird/ai-sdk`, `@openbird/memory-kit`, `@openbird/developer-tools`, `@openbird/cloud-storage`, `@openbird/identity-utils`).
- [x] Build practical integration examples (`basic-ai-app`, `memory-integration`, `storage-integration`).
- [ ] Improve developer documentation and API references.
- [ ] Establish community contribution and maintenance processes.
- [ ] Grow an ecosystem of independent contributors and maintainers.

Features are marked complete only when they are implemented and verified.

---

## 📄 License

This repository uses the **Apache License 2.0**.  
See [LICENSE](./LICENSE) for the applicable license terms.  
Third-party components remain subject to their respective licenses and notices.

---

## 🕊️ About OpenBird Solutions

OpenBird Solutions is the organization behind the OpenBird ecosystem.

We are working toward a connected technology environment where artificial intelligence, cloud infrastructure, developer tools, and digital services work together.

OpenBird Open Source represents our commitment to sharing useful technology with the wider developer community.

**Build. Share. Improve. Together.**

<p align="center">
  <strong>OpenBird Open Source</strong><br/>
  Building open technology for everyone.<br/><br/>
  <a href="https://github.com/hironxdev">GitHub</a> ·
  <a href="https://ai.openbird.site">OpenbirdAI</a> ·
  <a href="https://developer.openbird.site">Developer Portal</a>
</p>
