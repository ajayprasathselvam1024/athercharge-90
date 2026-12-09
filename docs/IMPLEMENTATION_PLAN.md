# AtherCharge 90 — Master Implementation Plan

## Phase Breakdown & Verification Gates

### Phase 1: Requirement Analysis, Research & Architecture (COMPLETE)
- **Deliverables:**
  - Feasibility investigation (`aamirxs/athr-plus-ios`, `karmugilen/athr-plus`, `NoobPratik/ather-home-assistant`, official Ather API search).
  - `docs/ATHER_API_FEASIBILITY.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_DOCUMENTATION.md`, `docs/SECURITY.md`, `docs/WINDOWS_SETUP.md`, `docs/IOS_BUILD_GUIDE.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`.
  - Root `.gitignore`, `.env.example`, `README.md`, and complete directory skeleton.
- **Exit Criteria:** All documentation accurate, no fabricated API claims, repository initialized.

---

### Phase 2: Backend Foundation (NestJS + Prisma + MySQL + Mock Provider)
- **Deliverables:**
  - NestJS project scaffold in `backend/` with TypeScript strict mode, Swagger (`/api/docs`), validation pipes, throttler rate limiting, exception filter, response interceptor.
  - `prisma/schema.prisma` with all 9 models, initial migration, and deterministic seed script (default owner user + `Ather Rizta Z` + `ChargingSettings` at `90%`).
  - `AuthModule` (JWT access + rotating refresh tokens) & `UsersModule`.
  - `AtherIntegrationModule` (`AtherProvider` interface + `MockAtherProvider` supporting simulated charging progression, remote start/stop, and test failure modes).
  - Core REST endpoints (`/api/health`, `/api/auth/*`, `/api/scooter*`, `/api/charging/settings`, `/api/integration/*`).
- **Exit Criteria:** `npm run build`, Prisma client generation, migration/seed, and unit/e2e tests for auth, scooter status, and mock provider pass.

---

### Phase 3: Monitoring & Automatic Cutoff Engine
- **Deliverables:**
  - `BatteryMonitoringModule` & `SchedulerModule` (configurable polling interval, overlap guard, smart DB persistence, stale reading detection, startup recovery).
  - `ChargingAutomationModule` (session creation/closure, atomic session locking, `80/85/90/95/100%` limit enforcement, bounded exponential backoff, independent `getChargingStatus()` OFF verification, manual start/stop with audit trail).
  - `ChargingHistoryModule` & `NotificationsModule` (deduplicated notifications for all 9 required events, APNs provider + DB `NotificationLog`).
  - Remaining REST endpoints (`/api/charging/start`, `/api/charging/stop`, `/api/charging/history`, `/api/charging/automation-logs`, `/api/notifications`).
- **Exit Criteria:** Full Jest unit + integration test suite covering all 18 required test scenarios passes with 0 failures.

---

### Phase 4: Native SwiftUI iOS Application
- **Deliverables:**
  - Complete SwiftUI Xcode project via `project.yml` (XcodeGen) in `mobile/AtherCharge90/` targeting iOS 17+ (iPhone 17 responsive layout, Light & Dark modes).
  - Custom App Icon assets (battery + lightning bolt + `90%` badge) and semantic color system.
  - Keychain token storage, `URLSession` `APIClient` with automatic refresh, `SwiftData` offline cache + stale-data banner.
  - All 5 required screens: Dashboard (animated circular battery gauge + start/stop controls), Charging Settings (80/85/90/95/100% picker + confirmations), Charging History, Automation Logs, Device Settings (connection test, sync timestamps, disconnect).
  - `UserNotifications` + `BGTaskScheduler` opportunistic background refresh + Swift XCTest suite.
- **Exit Criteria:** Swift project validated against XcodeGen spec, zero third-party dependency conflicts, all views/viewmodels/tests complete.

---

### Phase 5: Integration & Provider Verification
- **Deliverables:**
  - Explicit evaluation of whether an authorized, verified Ather integration path is available for the owner's Rizta Z.
  - Isolated, disabled-by-default `ExperimentalCerberusProvider` adapter (only activated when `ATHER_PROVIDER_MODE=experimental_cerberus` and valid owner credentials/tokens are supplied; never bypasses App Check).
  - Manual-only verification runbook (`npm run test:manual-scooter`) guarded by explicit interactive/env confirmation flags.
- **Exit Criteria:** Clear separation between verified mock mode and explicitly opted-in manual integration mode.

---

### Phase 6: Comprehensive Testing & Hardening
- **Deliverables:**
  - Full backend unit + integration + e2e test execution against MySQL (Docker).
  - Duplicate command protection, race-condition lock stress test, auth expiry, stale reading, timeout, and verification-failure tests.
  - Security audit checklist verification (no leaked secrets, strict DTOs, rate limiting, TLS/CORS headers).
- **Exit Criteria:** All automated suites green; zero unresolved security or cutoff-safety defects.

---

### Phase 7: DevOps, Cloud macOS Build & Deployment
- **Deliverables:**
  - Production `Dockerfile`, `docker-compose.yml`, MySQL backup scripts, GitHub Actions CI (backend test/lint + iOS XcodeGen/archive workflow), and `codemagic.yaml` for Cloud macOS iOS builds.
  - Complete deployment & TestFlight/device installation walkthroughs (`docs/IOS_BUILD_GUIDE.md`, `docs/DEPLOYMENT.md`).
- **Exit Criteria:** Docker stack builds and passes healthchecks locally on Windows; CI workflows validated; deployment & iOS installation guides finalized.
