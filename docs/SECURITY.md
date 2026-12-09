# AtherCharge 90 — Security Architecture & Controls

## 1. Threat Model & Trust Boundaries

1. **iPhone 17 <-> NestJS Backend:** Protected by HTTPS (TLS 1.2+), short-lived JWT access tokens (`15m`), and rotating refresh tokens (`30d`) stored exclusively in **Apple Keychain** (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`). Never stored in `UserDefaults`.
2. **NestJS Backend <-> Ather Integration:** Any external Ather token or integration configuration lives strictly server-side (`ScooterIntegration.encryptedCredentials`, AES-256-GCM encrypted using a server secret). The iOS app never receives Ather tokens, Firebase keys, or OTP credentials.
3. **Automated Cutoff Safety:** Remote power-control commands require fresh telemetry, valid connection state, and atomic session locking to prevent runaway or duplicate commands.

---

## 2. Implemented Security Controls

| Area | Control |
| --- | --- |
| **Password Storage** | Per-user salted `bcrypt`/`argon2` hashes; minimum password complexity enforced in DTOs. |
| **JWT & Refresh Rotation** | Access token (`15m`), hashed refresh token persisted in DB; reuse of a revoked refresh token invalidates the family. |
| **Input Validation** | NestJS `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`) rejects unexpected fields. |
| **Rate Limiting** | `@nestjs/throttler` guards auth and remote control endpoints against brute-force or accidental loops. |
| **Secret Hygiene** | `.env` excluded in `.gitignore`; `.env.example` contains placeholders only; structured logger redacts `authorization`, `password`, `token`, `secret`. |
| **Safe Default Flags** | `ATHER_PROVIDER_MODE=mock` and `ATHER_ENABLE_REAL_CUTOFF=false` by default; real scooter cutoff cannot execute accidentally. |
| **Auditability** | Every reading, threshold detection, command dispatch, verification result, and manual override is persisted in `ChargingAutomationLog` and `RemoteCommand`. |
| **No Security Circumvention** | AtherCharge 90 does not bypass Firebase App Check, SSL pinning, or authentication controls. |
