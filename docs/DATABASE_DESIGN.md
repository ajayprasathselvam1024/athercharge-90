# AtherCharge 90 — Database Design (Prisma + MySQL)

## 1. Overview

The backend uses **MySQL 8.0** managed through **Prisma ORM**. All monetary/numeric battery readings use strict integer or bounded `Decimal` types, all tables include `createdAt` and `updatedAt` timestamps, and all automation decisions are backed by immutable audit logs and session-level command tracking.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Scooter : owns
    User ||--o{ RefreshToken : holds
    User ||--o{ NotificationLog : receives
    Scooter ||--|| ScooterIntegration : connects_via
    Scooter ||--|| ChargingSettings : configured_with
    Scooter ||--o{ BatteryReading : records
    Scooter ||--o{ ChargingSession : runs
    ChargingSession ||--o{ ChargingAutomationLog : logs
    ChargingSession ||--o{ RemoteCommand : dispatches
    ChargingSession ||--o{ NotificationLog : triggers
```

---

## 3. Data Models (9 Core Models + Auth Support)

### 3.1 `User`
- `id`: UUID primary key (`@id @default(uuid())`)
- `email`: `String @unique`
- `passwordHash`: `String` (Argon2/bcrypt hash; never serialized)
- `displayName`: `String`
- `apnsDeviceToken`: `String?` (optional iPhone push token)
- `isActive`: `Boolean @default(true)`
- `createdAt`, `updatedAt`

### 3.2 `Scooter`
- `id`: UUID primary key
- `userId`: Foreign key -> `User.id` (`onDelete: Cascade`)
- `externalVehicleId`: `String` (unique per user, e.g., Ather scooter UUID)
- `name`: `String` (e.g., `"Ather Rizta Z"`)
- `model`: `String` (e.g., `"Rizta Z 3.7 kWh"`)
- `registrationNumber`: `String?`
- `isConnected`: `Boolean @default(false)`
- `lastBatteryPercent`: `Int?` (`0..100`)
- `lastChargingState`: `ChargingState` (`UNKNOWN | CHARGING | NOT_CHARGING | CHARGED | DISCONNECTED`)
- `lastSyncedAt`: `DateTime?`
- `createdAt`, `updatedAt`
- **Indexes:** `@@unique([userId, externalVehicleId])`, `@@index([userId])`

### 3.3 `ScooterIntegration`
- `id`: UUID primary key
- `scooterId`: `String @unique` -> `Scooter.id` (`onDelete: Cascade`)
- `providerType`: `IntegrationProvider` (`MOCK | EXPERIMENTAL_CERBERUS`)
- `authStatus`: `IntegrationAuthStatus` (`MOCK_ACTIVE | CONNECTED | EXPIRED | DISCONNECTED | ERROR`)
- `encryptedCredentials`: `String? @db.Text` (server-side AES-256-GCM encrypted payload; never returned by API)
- `tokenExpiresAt`: `DateTime?`
- `lastSuccessSyncAt`: `DateTime?`
- `lastErrorMessage`: `String?`
- `createdAt`, `updatedAt`

### 3.4 `ChargingSettings`
- `id`: UUID primary key
- `scooterId`: `String @unique` -> `Scooter.id` (`onDelete: Cascade`)
- `targetPercent`: `Int @default(90)` (validated against allowed set: `80, 85, 90, 95, 100`)
- `autoCutoffEnabled`: `Boolean @default(true)`
- `notificationsEnabled`: `Boolean @default(true)`
- `notifyOnStart`: `Boolean @default(true)`
- `notifyOnThreshold`: `Boolean @default(true)`
- `notifyOnStopVerified`: `Boolean @default(true)`
- `notifyOnFailure`: `Boolean @default(true)`
- `confirmManualActions`: `Boolean @default(true)`
- `createdAt`, `updatedAt`

### 3.5 `BatteryReading`
- `id`: UUID primary key
- `scooterId`: FK -> `Scooter.id` (`onDelete: Cascade`)
- `batteryPercent`: `Int` (`0..100`)
- `isCharging`: `Boolean`
- `chargerConnected`: `Boolean`
- `isConnected`: `Boolean`
- `estimatedRangeKm`: `Decimal? @db.Decimal(6, 2)`
- `sourceTimestamp`: `DateTime` (timestamp reported by scooter/provider)
- `receivedAt`: `DateTime @default(now())`
- `isStale`: `Boolean @default(false)`
- **Indexes:** `@@index([scooterId, receivedAt(sort: Desc)])`

### 3.6 `ChargingSession`
- `id`: UUID primary key
- `scooterId`: FK -> `Scooter.id` (`onDelete: Cascade`)
- `status`: `SessionStatus` (`ACTIVE | CUTOFF_IN_PROGRESS | COMPLETED | MANUAL_STOPPED | FAILED | ABORTED`)
- `stopReason`: `StopReason?` (`AUTO_CUTOFF | MANUAL_APP | EXTERNAL_UNPLUG | FULL_CHARGE | ERROR`)
- `targetPercent`: `Int`
- `startBatteryPercent`: `Int`
- `finalBatteryPercent`: `Int?`
- `startedAt`: `DateTime`
- `endedAt`: `DateTime?`
- `durationSeconds`: `Int?`
- `cutoffCommandIssued`: `Boolean @default(false)`
- `cutoffLockAcquiredAt`: `DateTime?`
- `cutoffVerified`: `Boolean @default(false)`
- `createdAt`, `updatedAt`
- **Indexes:** `@@index([scooterId, status])`, `@@index([scooterId, startedAt(sort: Desc)])`

### 3.7 `RemoteCommand`
- `id`: UUID primary key
- `sessionId`: `String?` FK -> `ChargingSession.id` (`onDelete: SetNull`)
- `scooterId`: FK -> `Scooter.id` (`onDelete: Cascade`)
- `idempotencyKey`: `String @unique` (e.g., `session:{sessionId}:cutoff:stop`)
- `commandType`: `CommandType` (`START_CHARGING | STOP_CHARGING`)
- `triggerSource`: `CommandTrigger` (`AUTO_CUTOFF | MANUAL_USER`)
- `status`: `CommandStatus` (`PENDING | SENT | ACKNOWLEDGED | VERIFIED_SUCCESS | VERIFICATION_FAILED | FAILED`)
- `attemptCount`: `Int @default(0)`
- `providerRequestId`: `String?`
- `errorMessage`: `String?`
- `sentAt`: `DateTime?`
- `acknowledgedAt`: `DateTime?`
- `verifiedAt`: `DateTime?`
- `createdAt`, `updatedAt`
- **Indexes:** `@@index([scooterId, createdAt(sort: Desc)])`, `@@index([sessionId])`

### 3.8 `ChargingAutomationLog`
- `id`: UUID primary key
- `scooterId`: FK -> `Scooter.id` (`onDelete: Cascade`)
- `sessionId`: `String?` FK -> `ChargingSession.id` (`onDelete: SetNull`)
- `eventType`: `AutomationEventType` (`BATTERY_READING_RECEIVED | THRESHOLD_DETECTED | OFF_COMMAND_INITIATED | OFF_COMMAND_ACKNOWLEDGED | CHARGING_STOPPED_VERIFIED | COMMAND_FAILED | RETRY_ATTEMPT | API_CONNECTION_FAILURE | STALE_READING_SKIPPED | AUTH_EXPIRED | MANUAL_OVERRIDE`)
- `level`: `LogLevel` (`INFO | WARN | ERROR`)
- `message`: `String @db.VarChar(500)`
- `metadata`: `Json?`
- `createdAt`: `DateTime @default(now())`
- **Indexes:** `@@index([scooterId, createdAt(sort: Desc)])`, `@@index([sessionId])`

### 3.9 `NotificationLog`
- `id`: UUID primary key
- `userId`: FK -> `User.id` (`onDelete: Cascade`)
- `sessionId`: `String?` FK -> `ChargingSession.id` (`onDelete: SetNull`)
- `eventType`: `NotificationEventType` (`CHARGING_STARTED | THRESHOLD_REACHED | OFF_COMMAND_INITIATED | CHARGING_STOPPED_VERIFIED | CUTOFF_FAILED | MONITORING_UNAVAILABLE | SCOOTER_DISCONNECTED | AUTH_EXPIRED | STALE_READING`)
- `title`: `String`
- `body`: `String @db.VarChar(500)`
- `deliveryChannel`: `String` (`APNS | IN_APP_LOG`)
- `deliveryStatus`: `NotificationDeliveryStatus` (`PENDING | DELIVERED | LOGGED_ONLY | FAILED`)
- `dedupeKey`: `String?`
- `sentAt`: `DateTime?`
- `createdAt`: `DateTime @default(now())`
- **Indexes:** `@@index([userId, createdAt(sort: Desc)])`, `@@index([dedupeKey])`

---

## 4. Concurrency & Integrity Guarantees

1. **Idempotent Cutoff:** `RemoteCommand.idempotencyKey` has a database `@unique` constraint (`cutoff:{sessionId}`), guaranteeing the backend cannot create duplicate automatic stop commands for the same session.
2. **Atomic Session Lock:** Acquiring a cutoff lock executes a conditional `updateMany` (`WHERE id = sessionId AND cutoffCommandIssued = false AND status = 'ACTIVE'`), ensuring only one worker proceeds if concurrent ticks occur.
3. **Zero Credential Leakage:** `ScooterIntegration.encryptedCredentials` and `User.passwordHash` are excluded from all API DTOs via explicit field selection/serialization.
