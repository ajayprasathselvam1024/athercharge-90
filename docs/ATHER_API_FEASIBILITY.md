# Ather API Technical Feasibility Report

**Project:** AtherCharge 90 (Ather Rizta Z Smart Charging Cutoff)  
**Assessment Date:** December 2026  
**Status:** Official Public Developer API Unavailable — Mock-First Architecture Required

---

## 1. Executive Summary

Ather Energy **does not provide an official public developer API**, OpenAPI specification, developer portal, or third-party OAuth 2.0 integration for individual vehicle owners. While the Ather Rizta Z supports remote charging ON/OFF inside the official Ather mobile application (via AtherStack cloud updates), third-party automation cannot rely on a sanctioned developer API.

Investigation of open-source community repositories—including [`aamirxs/athr-plus-ios`](https://github.com/aamirxs/athr-plus-ios), [`karmugilen/athr-plus`](https://github.com/karmugilen/athr-plus), [`NoobPratik/ather-home-assistant`](https://github.com/NoobPratik/ather-home-assistant), and [`tilaksidduram/ather_electric`](https://github.com/tilaksidduram/ather_electric)—confirms that community tools communicate with Ather's private mobile-app backend (`https://cerberus.ather.io` and `wss://cerberus.ather.io`). Critically, `aamirxs/athr-plus-ios` documents that canonical login routes enforce **Firebase App Check** (`X-Firebase-AppCheck`), which cannot be legitimately minted outside Ather's officially signed app binaries or developer-registered Firebase debug tokens.

**Conclusion:**
- **Production remote charging automation against Ather's cloud is currently blocked on official API access and legitimate App Check authentication.**
- **Recommended Path:** Build the complete AtherCharge 90 platform against a clean `AtherProvider` interface with a high-fidelity, deterministic `MockAtherProvider` enabled by default. Never bypass App Check, never embed private tokens in the iOS client, and never claim verified real-scooter cutoff until an integration path is explicitly verified by the owner in a supervised environment.

---

## 2. Official Ather Developer Ecosystem Findings

| Capability | Official Public Status | Evidence / Notes |
| --- | --- | --- |
| Public Developer Portal / OpenAPI | **Not Available** | Ather Energy provides no public REST/GraphQL/WebSocket API documentation or API key registration for consumers. |
| Official Third-Party OAuth 2.0 | **Not Available** | No user-delegated consent flow exists for third-party apps. |
| Ather Open-Source GitHub (`@AtherEnergy`) | **Infrastructure Only** | Public repositories cover embedded/IoT tools (e.g., `rumqtt`, CAN/SDK tooling), not consumer cloud APIs. |
| Official Remote Charging Feature | **Official App Only** | Supported on Ather Rizta Z and 450 series via AtherStack and the official Ather iOS/Android app. |
| Official Smart Home Integrations | **Closed / Limited** | Limited first-party integrations (e.g., Alexa skill) rather than open programmatic webhooks or APIs. |

---

## 3. Community / Reverse-Engineered Implementation Analysis

### 3.1 `aamirxs/athr-plus-ios` (SwiftUI iOS Port of `karmugilen/athr-plus`)
Direct inspection of `aamirxs/athr-plus-ios` (`AtherAPI.swift`, `AuthInterceptor.swift`, `Constants.swift`, `AuthViewModel.swift`) reveals the current state of Ather's mobile backend (`https://cerberus.ather.io`):

1. **Authentication & Firebase App Check Gating:**
   - Canonical login OTP routes (`POST /api/v2/req/9a11` to send OTP, `POST /api/v2/req/9a12` to verify OTP) **enforce Firebase App Check** via the `X-Firebase-AppCheck` header. Missing or invalid App Check tokens return HTTP `401` with `errorCode: 1013` (missing) or `1014` (invalid).
   - Un-gated signup OTP routes (`POST /api/v2/req/8b21` and `POST /api/v2/req/8b22`) deliver/verify 5-digit SMS OTPs, **but Ather does not issue an account session token (`token`) on that route for existing accounts**.
   - As a result, `aamirxs/athr-plus-ios` falls back to requiring either a pre-registered Firebase App Check debug token or manual Bearer token entry ("Sign in with Ather Token").
   - Header fingerprinting is expected (`Source: ATHER_APP_IOS/...`, `X-Platform`, `X-Platform-Version`, `User-Agent`).

2. **Vehicle Discovery & Telemetry Endpoints Observed:**
   - Account / Vehicle list: `GET /api/v1/me` or `GET /api/v2/auth/user/scooters/firebase-dbs` (returns `scooter_uuid` in `shardDetails`).
   - Reported vehicle shadow snapshot: `GET /api/v1/devices/shadows/scooters/properties?uuid={vehicleId}&state=reported`.
     - Parsed telemetry paths include `telemetry.bike.battery_soc` (or `soc` / `shortSOC`), `telemetry.bike.odo`, `telemetry.bike.predicted_mode_range`, `telemetry.bike.gps_location`, `telemetry.charging.chargingStatus`, and `telemetry.charging.chargingHeartBeat`.

3. **Remote Charging Command Observed:**
   - Shadow desired-state update: `POST /api/v1/devices/shadows/scooters?uuid={vehicleId}`
   - Payload structure:
     ```json
     {
       "state": {
         "desired": {
           "remote_charging": {
             "state": 1,
             "action": "start" | "stop",
             "error": "0",
             "timestamp": 1700000000000
           }
         }
       },
       "request_id": "ma_<vehicleId>"
     }
     ```
   - **Critical Observation:** A `200 OK` response from the shadow endpoint only indicates that the cloud accepted the `desired` state write. It does **not** guarantee the scooter received the command over LTE or stopped charging. Independent verification of `reported` charging state (`chargingStatus`, `chargingHeartBeat`, `vehicle_state`) is mandatory.

### 3.2 `NoobPratik/ather-home-assistant` & `tilaksidduram/ather_electric`
Direct inspection of `NoobPratik/ather-home-assistant` (`const.py`, `config_flow.py`, `switch.py`, `__init__.py`) confirms:
- **Legacy OTP routes:** Uses `/auth/v2/generate-login-otp` and `/auth/v2/verify-login-otp` (which are susceptible to deprecation or App Check enforcement).
- **WebSocket Delta Stream:** Uses `wss://cerberus.ather.io/api/v1/ws/devices/shadows/onchange?uuid={uuid}` to stream updates for `telemetry.bike`, `telemetry.charging`, `telemetry.tpms`, and `scooters.remote_charging`.
- **Stale Packet Protection:** Compares `telemetry.bike.last_synced_time` against the last seen timestamp and drops out-of-order/stale telemetry packets.
- **Remote Charging Precondition:** Explicitly disables remote charging switch commands unless `vehicle_state` is `charging`/`charged`, `chargingStatus == "charging"`, or `chargingHeartBeat == "on"` (charger physically connected and active).
- **Smart-Plug Fallback Pattern:** Community owners frequently pair telemetry monitoring with a Wi-Fi/Zigbee smart plug on the wall outlet when cloud remote-stop commands are unavailable or unreliable.

---

## 4. Capability Matrix (Verified vs Experimental vs Unsupported)

| Capability | Status in Official API | Status in Unofficial Gateway | AtherCharge 90 Status |
| --- | --- | --- | --- |
| Retrieve battery % (SoC) | Unsupported (no public API) | Experimental (`shadows/scooters/properties` & WS) | Implemented via `MockAtherProvider` (`getBatteryStatus`) |
| Retrieve charging status | Unsupported | Experimental (`telemetry.charging`) | Implemented via `MockAtherProvider` (`getChargingStatus`) |
| Remote charging ON / OFF | Unsupported | Experimental (`POST shadows/scooters` `remote_charging`) | Implemented via `MockAtherProvider` (`startCharging` / `stopCharging`) |
| Independent OFF verification | Unsupported | Experimental (re-read `reported` shadow state) | Enforced in `ChargingAutomationService` |
| Automated OTP login without App Check | Unsupported | **Blocked** (Error `1013`/`1014` on canonical routes) | Not bypassed; explicit limitation documented |
| Token refresh | Unsupported | Unverified long-term (`/v1/auth/refresh`) | Backend-managed token vault interface (mocked in Phase 2–4) |

---

## 5. Technical Limitations & Risks

1. **Authentication & App Check Barrier:**
   - Ather's production gateway uses Firebase App Check (`ather-production`). Attempting to forge App Check tokens or circumvent attestation violates security guidelines and will fail or risk account suspension.
2. **Undocumented Schema & Endpoint Drift:**
   - Routes such as `/api/v2/req/9a11` or `/api/v1/devices/shadows/scooters` are internal mobile app endpoints. Any Ather app update can alter payloads, headers, or encryption/pinning without notice.
3. **Rate Limits & Polling Constraints:**
   - Ather does not publish rate limits. Aggressive polling (e.g., every 1–5 seconds from a cloud server) could trigger HTTP `429` throttling or token revocation. Default backend polling should be conservative (`30s`–`60s` when charging, slower or paused when idle/disconnected) and strictly respect backoff.
4. **Vehicle LTE Connectivity & Sleep Cycles:**
   - The Rizta Z communicates via an embedded cellular modem. Underground/basement parking with weak LTE signal causes stale `last_synced_time` timestamps and delayed shadow state convergence.
5. **Shadow Eventual Consistency:**
   - Writing `desired.remote_charging.action = "stop"` is asynchronous. The scooter must wake/acknowledge and report `chargingStatus != "Charging"` back to the `reported` shadow before cutoff can be considered successful.
6. **Hardware/Firmware Variance:**
   - Telemetry field names (`battery_soc` vs `soc`, `chargingHeartBeat`) vary across Ather firmware generations and models (450X vs Rizta Z).

---

## 6. Security Considerations

- **Zero Ather Secrets in iOS:** The iPhone app must **never** store Ather account tokens, Firebase keys, or OTP credentials. It authenticates solely with the personal AtherCharge 90 NestJS backend using short-lived JWT access tokens + rotating refresh tokens stored in Apple Keychain.
- **Backend Credential Isolation:** Any future verified Ather session token must reside only in encrypted/protected server-side storage (`ScooterIntegration`) and never be serialized in REST responses or logs.
- **No App Check Circumvention:** AtherCharge 90 will not implement certificate-pinning bypasses, binary extraction, or forged device attestation.
- **Cutoff Safety Controls:**
  - `ATHER_ENABLE_REAL_CUTOFF=false` by default.
  - Stale readings (`age > ATHER_STALE_READING_THRESHOLD_SEC`) never trigger automated commands.
  - Session-level locks and idempotency keys prevent duplicate OFF commands.
  - Never auto-restart charging after a cutoff.

---

## 7. Integration Recommendation

1. **Phase 2–4 (Immediate):** Implement all backend services, database persistence, monitoring scheduler, automatic cutoff state machine, notifications, and SwiftUI iOS client using `AtherProvider` backed by **`MockAtherProvider`**. Include rich mock simulation controls (battery progression, stale data, API timeouts, failed OFF command, scooter disconnect) to validate every safety edge case.
2. **Phase 5 (Experimental / Supervised Evaluation Only):**
   - Provide a separate, disabled-by-default `ExperimentalCerberusProvider` stub/adapter behind a feature flag (`ATHER_PROVIDER_MODE=experimental_cerberus`), or evaluate an official hardware-level fallback (e.g., smart plug relay triggered by verified telemetry) if Ather does not open an official API.
   - Keep `RealAtherProvider` disabled in production unless the owner explicitly supplies a valid, authorized session mechanism and completes supervised physical verification with the Rizta Z.

---

## 8. Testing Requirements Derived from Feasibility

- Simulate full charging curves across `80%`, `85%`, `90%`, `95%`, and `100%` limits.
- Simulate `200 OK` command acceptance where the scooter **fails** to transition to `NOT_CHARGING` (must report failure, never false-success).
- Simulate stale telemetry timestamps (`last_synced_time` older than threshold) -> must block cutoff decision.
- Simulate HTTP `401` (expired token), HTTP `429` (rate limit), network timeout, and disconnected scooter.
- Verify idempotency and session locking when concurrent monitoring ticks or manual requests occur.
- Maintain a strictly isolated, manual-only real-scooter verification checklist (never run in CI/automated tests).
