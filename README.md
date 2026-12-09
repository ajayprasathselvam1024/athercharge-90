# AtherCharge 90

**Smart EV Charging Automation System for Ather Rizta Z**

AtherCharge 90 is a personal EV charging automation system designed to monitor battery state-of-charge (SoC) via a NestJS backend and automatically stop charging when the scooter reaches a configurable target limit (default **90%**, selectable across **80% / 85% / 90% / 95% / 100%**), delivering verified status notifications to an iPhone 17 running a native SwiftUI companion app.

---

## Current Project Phase

**All 7 Implementation Phases Complete (Mock-Verified; Real Rizta Z Supervised Run Pending Owner Token).**

- Backend: NestJS + Prisma + MySQL + Monitoring & Cutoff Engine + Option 1 `ExperimentalCerberusProvider` (8 unit suites / 43 tests + e2e hardened)
- iOS App: Native SwiftUI + MVVM + Keychain + SwiftData + XcodeGen (`mobile/AtherCharge90`)
- DevOps & Cloud macOS: `Dockerfile`, `docker-compose.yml`, `backend/railway.json`, `netlify.toml` + `web-status/`, `.github/workflows/ci.yml`, and `codemagic.yaml`

> [!IMPORTANT]
> **Ather API Feasibility Finding:** Ather Energy does **not** provide an official public developer API or third-party OAuth flow. Community projects (`aamirxs/athr-plus-ios`, `karmugilen/athr-plus`, `NoobPratik/ather-home-assistant`) interact with Ather's undocumented mobile gateway (`cerberus.ather.io`), where login OTP verification is gated by **Firebase App Check**. Accordingly, AtherCharge 90 is architected around a strict `AtherProvider` abstraction with a deterministic `MockAtherProvider` enabled by default, ensuring zero credential exposure, zero App Check circumvention, and safe verification before any real scooter testing. See [docs/ATHER_API_FEASIBILITY.md](docs/ATHER_API_FEASIBILITY.md).

---

## Architecture Overview

- **iOS App (`mobile/AtherCharge90`)**: Native SwiftUI (MVVM), `URLSession` networking, Apple Keychain token storage, `SwiftData` offline cache/history, `UserNotifications`, and `BGTaskScheduler` opportunistic background refresh. Never communicates directly with Ather servers or stores Ather credentials.
- **Backend (`backend/`)**: NestJS + TypeScript, Prisma ORM + MySQL, JWT auth with refresh-token rotation, state-based Automatic Cutoff Engine (session locking, idempotency, stale-data rejection, independent OFF verification), configurable Monitoring Engine, Swagger OpenAPI docs, and APNs integration.
- **Infrastructure (`infra/` & root compose)**: Docker + MySQL + GitHub Actions CI + Cloud macOS (Codemagic / GitHub Actions) iOS build pipeline for Windows-first development.

---

## Repository Structure

```text
athercharge-90/
├── backend/
│   └── src/
│       ├── auth/
│       ├── users/
│       ├── scooter/
│       ├── ather-integration/
│       ├── battery-monitoring/
│       ├── charging-automation/
│       ├── charging-history/
│       ├── notifications/
│       ├── scheduler/
│       ├── common/
│       ├── config/
│       └── prisma/
├── mobile/
│   └── AtherCharge90/
│       ├── App/
│       ├── Models/
│       ├── Views/
│       ├── ViewModels/
│       ├── Services/
│       ├── Networking/
│       ├── Storage/
│       ├── Notifications/
│       ├── Components/
│       └── Resources/
├── infra/
├── docs/
│   ├── ATHER_API_FEASIBILITY.md
│   ├── ARCHITECTURE.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── DATABASE_DESIGN.md
│   ├── API_DOCUMENTATION.md
│   ├── SECURITY.md
│   ├── WINDOWS_SETUP.md
│   ├── IOS_BUILD_GUIDE.md
│   ├── DEPLOYMENT.md
│   └── TESTING.md
├── .env.example
├── .gitignore
└── README.md
```

---

## Documentation Index

| Document | Purpose |
| --- | --- |
| [Ather API Feasibility Report](docs/ATHER_API_FEASIBILITY.md) | Research findings on official vs community Ather APIs, Firebase App Check, risks, and provider design |
| [Architecture](docs/ARCHITECTURE.md) | System topology, component responsibilities, cutoff state machine, and data flows |
| [Implementation Plan](docs/IMPLEMENTATION_PLAN.md) | 7-phase roadmap, milestones, and verification gates |
| [Database Design](docs/DATABASE_DESIGN.md) | Prisma + MySQL relational schema across 9 models |
| [API Documentation](docs/API_DOCUMENTATION.md) | REST endpoints, envelopes, auth, rate limits, and Swagger spec |
| [Security](docs/SECURITY.md) | Threat model, JWT/Keychain/secret management, and safe cutoff controls |
| [Windows Setup](docs/WINDOWS_SETUP.md) | Local Windows development workflow (Node.js, Docker, MySQL, Prisma) |
| [iOS Build Guide](docs/IOS_BUILD_GUIDE.md) | Cloud macOS / Codemagic / GitHub Actions builds, signing, and TestFlight |
| [Deployment](docs/DEPLOYMENT.md) | Low-cost Docker + AWS EC2/Lightsail deployment and backups |
| [Testing](docs/TESTING.md) | Unit, integration, failure-mode, and manual real-scooter verification plans |
