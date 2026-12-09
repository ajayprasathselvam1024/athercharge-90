# AtherCharge 90 — Testing & Verification Strategy

## 1. Core Safety Rule

- **Automated tests MUST NEVER call real Ather servers or dispatch real scooter commands.**
- All unit, integration, and end-to-end tests execute against `MockAtherProvider` and isolated test databases/mocks.
- Real-scooter evaluation is restricted to an explicit, manually triggered verification script (`ATHER_PROVIDER_MODE=experimental_cerberus`, `MANUAL_REAL_SCOOTER_TEST=true`).

---

## 2. Required Automated Test Scenarios

| # | Scenario | Expected Behavior |
| --- | --- | --- |
| 1 | Battery percentage retrieval | Valid `0..100` integer persisted & returned |
| 2 | Charging status retrieval | Accurately distinguishes `CHARGING`, `NOT_CHARGING`, `CHARGED`, `DISCONNECTED` |
| 3 | `80%` cutoff | Stops & verifies when battery >= `80%` |
| 4 | `85%` cutoff | Stops & verifies when battery >= `85%` |
| 5 | `90%` cutoff (default) | Stops & verifies when battery >= `90%` |
| 6 | `95%` cutoff | Stops & verifies when battery >= `95%` |
| 7 | `100%` cutoff | Stops & verifies when battery >= `100%` |
| 8 | Threshold reached | Acquires lock, dispatches stop, verifies OFF, logs & notifies |
| 9 | Threshold not reached | Continues monitoring without sending stop command |
| 10 | Duplicate OFF commands | Atomic session lock + `RemoteCommand.idempotencyKey` prevents duplicate dispatch |
| 11 | Failed OFF command | Bounded retries -> marks failed -> sends failure notification (never false success) |
| 12 | Expired authentication | Aborts cutoff, marks integration `EXPIRED`, notifies user |
| 13 | Stale readings | `age > threshold` -> logs `STALE_READING_SKIPPED`, blocks automated cutoff |
| 14 | Scooter disconnection | Marks scooter disconnected, does not issue blind cutoff |
| 15 | Backend restart recovery | Resumes active sessions cleanly without duplicate commands |
| 16 | Network timeout | Handled gracefully with timeout error log and bounded backoff |
| 17 | Charging OFF verification | `stopCharging()` accepted + `getChargingStatus()` returns `isCharging=false`; if still `true`, marks verification failed |
| 18 | Notification delivery | Distinguishes command initiated vs verified stopped vs failure; deduplicates alerts |

---

## 3. Manual Real-Scooter Verification Gate (Phase 5/7 Only)

Before enabling `ATHER_ENABLE_REAL_CUTOFF=true`:
1. Confirm `testConnection()` succeeds in Device Settings.
2. Confirm live battery reading matches official Ather app within 1%.
3. Plug in charger while physically present next to Rizta Z.
4. Set threshold slightly above current SoC (e.g., current + 2%) and supervise full cutoff + independent OFF verification.
