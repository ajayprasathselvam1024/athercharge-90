# AtherCharge 90 — System Architecture

## 1. Architectural Principles

1. **Backend-Driven Automation:** All battery polling, threshold evaluation, locking, command dispatch, and verification run on the NestJS backend. iOS background execution (`BGTaskScheduler`) is strictly opportunistic for UI refresh and never relied upon for cutoff timing.
2. **Provider Isolation (`AtherProvider`):** The domain logic depends strictly on an abstract `AtherProvider` contract (`getBatteryStatus`, `getChargingStatus`, `startCharging`, `stopCharging`, `testConnection`). Switching between `MockAtherProvider` and any future verified provider requires zero changes to the cutoff engine, REST API, or iOS app.
3. **Verify-Before-Confirm:** Sending `stopCharging()` is never sufficient to declare success. The cutoff engine must verify command acknowledgement **and** independently re-poll `getChargingStatus()` to confirm `isCharging === false` before marking a session completed or sending a success notification.
4. **Fail-Safe Defaults:** Stale readings, disconnected scooters, expired authentication, or ambiguous responses halt automatic cutoff and alert the user rather than issuing blind retries.
5. **Thin, Offline-Resilient iOS Client:** The SwiftUI app uses MVVM, stores AtherCharge 90 JWT tokens in Apple Keychain, caches the last known state in SwiftData, and clearly flags stale/offline data.

---

## 2. High-Level Component Topology

```mermaid
flowchart LR
    subgraph iPhone["iPhone 17 (SwiftUI + MVVM)"]
        UI["SwiftUI Views\n(Dashboard, Settings, History, Logs, Device)"]
        VM["ViewModels"]
        Net["URLSession APIClient\n+ Keychain"]
        Cache["SwiftData Cache"]
        Push["UNUserNotificationCenter\n+ BGTaskScheduler"]
        UI --> VM --> Net
        VM --> Cache
        VM --> Push
    end

    subgraph Backend["NestJS Backend (Docker / AWS)"]
        API["REST Controllers\n(JWT + Throttler + DTO Validation)"]
        Auth["Auth & Users\n(JWT Access + Rotating Refresh)"]
        Mon["BatteryMonitoringService\n+ Scheduler (Non-overlapping Cron)"]
        Auto["ChargingAutomationService\n(State Machine + Session Lock + Verification)"]
        Hist["ChargingHistoryService\n& Audit Logs"]
        Notif["NotificationsService\n(DB Log + APNs Adapter)"]
        Prov["AtherProvider Interface"]
        Mock["MockAtherProvider\n(Deterministic Simulator)"]
        Real["Experimental/Real Provider\n(Disabled by Default)"]
        DB[("MySQL 8\nvia Prisma ORM")]

        API --> Auth
        API --> Auto
        API --> Hist
        API --> Notif
        Mon --> Prov
        Mon --> Auto
        Auto --> Prov
        Auto --> Hist
        Auto --> Notif
        Prov --> Mock
        Prov -.-> Real
        Auth --> DB
        Mon --> DB
        Auto --> DB
        Hist --> DB
        Notif --> DB
    end

    APNs["Apple Push Notification service (APNs)"]

    Net <-- "HTTPS REST (JWT)" --> API
    Notif -- "Push when enabled" --> APNs
    APNs -.-> Push
```

---

## 3. Automatic Cutoff State Machine

```mermaid
stateDiagram-v2
    [*] --> IDLE: Scooter Disconnected / Not Charging
    IDLE --> MONITORING: Charger Connected & Active Charging
    MONITORING --> MONITORING: Battery < Target OR Stale Reading
    MONITORING --> LOCKED_THRESHOLD_REACHED: Valid Fresh Reading >= Target\n& Acquire Session Lock
    LOCKED_THRESHOLD_REACHED --> COMMAND_SENT: Dispatch stopCharging()
    COMMAND_SENT --> VERIFYING_STOP: Command Acknowledged
    COMMAND_SENT --> CUTOFF_FAILED: Timeout / Auth Expired / Rejected\n(after bounded retries)
    VERIFYING_STOP --> CUTOFF_VERIFIED: Re-poll confirms isCharging == false
    VERIFYING_STOP --> CUTOFF_FAILED: Still charging after verification window
    CUTOFF_VERIFIED --> IDLE: Notify Success & Close Session\n(No auto-restart)
    CUTOFF_FAILED --> IDLE: Notify Failure & Require Attention
```

### Cutoff Safety Guarantees
- **Session Lock (`cutoffLockAcquiredAt` / `cutoffCommandIssued`):** Database-backed atomic lock (`UPDATE ... WHERE cutoffCommandIssued = false`) prevents duplicate OFF commands even if two ticks or manual triggers overlap.
- **Stale Data Guard:** If `readingTimestamp` is older than `ATHER_STALE_READING_THRESHOLD_SEC` (default `180s`), the engine logs `STALE_READING_DETECTED`, optionally notifies once per session, and skips threshold evaluation.
- **Controlled Retries:** Transient network failures use bounded exponential backoff (`MONITORING_MAX_RETRIES`, `MONITORING_RETRY_BACKOFF_MS`) only while idempotency holds; authentication errors (`401`) abort immediately and emit an auth-expired notification.
- **No Auto-Restart:** Once `CUTOFF_VERIFIED` is reached, `autoRestart` is strictly prohibited for that session.

---

## 4. Monitoring Engine Design

- Driven by `@nestjs/schedule` with an in-process overlap guard (`isTickRunning`) plus database timestamps so overlapping polling jobs never execute concurrently.
- Adaptive/configurable interval (`MONITORING_POLL_INTERVAL_SEC`, default `30s`) respecting API rate limits.
- **Smart Persistence:** Only writes a new `BatteryReading` row when battery %, charging status, connection state, or a heartbeat persistence interval (`>= 60s`) changes—avoiding unbounded database bloat.
- **Restart Recovery:** On NestJS startup (`OnModuleInit`), the monitoring service inspects open `ACTIVE` or `CUTOFF_IN_PROGRESS` `ChargingSession` rows in MySQL, clears stale crashed locks older than a safe lease window, and resumes safe monitoring/verification.

---

## 5. Module Layout

### Backend (`backend/src/`)
- `config/`: Typed environment validation (`NODE_ENV`, DB, JWT, `ATHER_PROVIDER_MODE`, `ATHER_ENABLE_REAL_CUTOFF`, polling, APNs).
- `prisma/`: `PrismaService` lifecycle + schema/migrations/seed.
- `common/`: Global response envelope interceptor, exception filter, correlation IDs, structured logger, decorators.
- `auth/` & `users/`: User registration/login, Argon2/bcrypt password hashing, JWT access tokens, rotating hashed refresh tokens.
- `scooter/`: Scooter metadata, integration status, connection test endpoint.
- `ather-integration/`: `AtherProvider` interface, DTOs, `MockAtherProvider` (with stateful charging simulation & failure-injection hooks for tests), provider factory.
- `battery-monitoring/`: Polling cycle, freshness validation, `BatteryReading` persistence, stale-reading detection.
- `charging-automation/`: `ChargingSettings` management, `ChargingSession` lifecycle, atomic session locking, `RemoteCommand` tracking, bounded retry/backoff, independent OFF verification.
- `charging-history/`: Session history queries, automation audit logs.
- `notifications/`: Notification persistence (`NotificationLog`), deduplication, APNs HTTP/2 provider adapter (graceful no-op log mode when APNs keys are unconfigured).
- `scheduler/`: Configurable interval runner with overlap guard and graceful shutdown.

### Mobile (`mobile/AtherCharge90/`)
- `App/`: `@main` entry point, dependency container, `BGTaskScheduler` registration.
- `Models/`: `Codable` domain DTOs matching backend envelopes (`Scooter`, `BatteryReading`, `ChargingSettings`, `ChargingSession`, `AutomationLog`, `AppNotification`).
- `Networking/`: `APIClient` (async/await `URLSession`, configurable timeout, JWT Bearer attachment, single-flight 401 refresh).
- `Storage/`: `KeychainStore` (tokens only), `SwiftData` models for offline last-known snapshot & cached history.
- `Services/`: `AuthService`, `ScooterService`, `ChargingService`, `NotificationService`.
- `ViewModels/`: `DashboardViewModel`, `ChargingSettingsViewModel`, `ChargingHistoryViewModel`, `AutomationLogsViewModel`, `DeviceSettingsViewModel`, `AuthViewModel`.
- `Views/` & `Components/`: Animated circular battery ring, connection status pills, Dashboard, Charging Settings, Charging History, Automation Logs, Device Settings, login/onboarding view.
- `Resources/`: `Assets.xcassets` (AppIcon spec + light/dark AccentColor), `Info.plist`, `project.yml` (XcodeGen).
