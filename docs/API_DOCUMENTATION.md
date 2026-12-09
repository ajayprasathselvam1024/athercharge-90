# AtherCharge 90 — REST API Documentation

**Base URL (Local):** `http://localhost:3000/api`  
**Swagger UI:** `http://localhost:3000/api/docs`  
**Authentication:** Bearer JWT (`Authorization: Bearer <accessToken>`) on all routes except `/api/health` and `/api/auth/*`.

---

## 1. Standard Response Envelope

### Success Response
```json
{
  "success": true,
  "data": {},
  "timestamp": "2026-12-09T07:45:00.000Z",
  "requestId": "req_01J..."
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "STALE_BATTERY_READING",
    "message": "Latest battery reading is older than 180 seconds.",
    "statusCode": 409
  },
  "timestamp": "2026-12-09T07:45:00.000Z",
  "requestId": "req_01J..."
}
```

---

## 2. Authentication Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | Authenticate user (`email`, `password`) -> returns `accessToken`, `refreshToken`, `user` |
| `POST` | `/api/auth/refresh` | Public | Rotate refresh token -> returns new `accessToken` + `refreshToken` |
| `POST` | `/api/auth/logout` | Bearer | Revoke current refresh token |
| `POST` | `/api/auth/device-token` | Bearer | Register iPhone APNs device token |

---

## 3. Core Required Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Liveness, MySQL connectivity, scheduler status, active provider mode (`mock` / `experimental_cerberus`) |
| `GET` | `/api/scooter` | Bearer | Scooter summary (`Ather Rizta Z`), connection status, battery, charging status, last synced time |
| `GET` | `/api/scooter/battery` | Bearer | Latest battery reading, freshness (`isStale`, `ageSeconds`), estimated range |
| `GET` | `/api/scooter/charging-status` | Bearer | Current charging state, active session summary, cutoff state |
| `GET` | `/api/charging/settings` | Bearer | Get `targetPercent` (`80|85|90|95|100`), `autoCutoffEnabled`, notification preferences |
| `PATCH` | `/api/charging/settings` | Bearer | Update charging limit and automation/notification toggles (strict DTO whitelist) |
| `POST` | `/api/charging/start` | Bearer | Manual remote start charging command (creates `RemoteCommand` + audit log) |
| `POST` | `/api/charging/stop` | Bearer | Manual remote stop charging command with independent OFF verification |
| `GET` | `/api/charging/history` | Bearer | Paginated charging sessions (`date`, `startedAt`, `startBatteryPercent`, `finalBatteryPercent`, `durationSeconds`, `targetPercent`, `stopReason`, `cutoffVerified`) |
| `GET` | `/api/charging/automation-logs` | Bearer | Paginated `ChargingAutomationLog` entries (`BATTERY_READING_RECEIVED`, `THRESHOLD_DETECTED`, etc.) |
| `GET` | `/api/integration/status` | Bearer | Provider type, integration auth status, last successful sync, error state (zero secrets exposed) |
| `POST` | `/api/integration/configure-token` | Bearer | Encrypts and stores owner-supplied Ather Bearer token server-side for Option 1 experimental mode |
| `POST` | `/api/integration/test` | Bearer | Runs `provider.testConnection()` and updates integration health metadata |
| `POST` | `/api/integration/disconnect` | Bearer | Disconnects integration cleanly and pauses automated commands |
| `GET` | `/api/notifications` | Bearer | Paginated `NotificationLog` history |

---

## 4. Rate Limiting & Validation

- Global rate limit via `@nestjs/throttler` (`60` requests / `60s` default; stricter limit on `/api/auth/login` and `/api/charging/start|stop`).
- `ValidationPipe` configured with `whitelist: true`, `forbidNonWhitelisted: true`, and `transform: true`.
- `targetPercent` strictly validated via `@IsIn([80, 85, 90, 95, 100])`.
