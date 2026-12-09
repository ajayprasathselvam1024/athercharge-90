# iOS Build, Signing & Deployment Guide (Windows -> Cloud macOS)

> [!IMPORTANT]
> A Windows machine **cannot run Xcode or compile iOS apps natively**. All SwiftUI source files are authored on Windows and built in the cloud on macOS runners (Codemagic or GitHub Actions `macos-14`/`macos-15`).

---

## 1. Build Workflow (Zero Local Mac Required)

1. **Project Generation (`XcodeGen`):** Instead of maintaining fragile hand-edited `.xcodeproj` XML on Windows, `mobile/AtherCharge90/project.yml` defines targets, entitlements, `Info.plist`, and asset catalogs declaratively. Cloud macOS runs `xcodegen generate` to produce `AtherCharge90.xcodeproj`.
2. **Cloud macOS Build Options:**
   - **Option A — Codemagic (Recommended for personal iOS CI/CD):** Free tier provides monthly macOS build minutes, native App Store Connect / TestFlight upload, automatic iOS code signing management, and `.ipa` artifact downloads.
   - **Option B — GitHub Actions (`macos-14`):** Generates an unsigned `.xcarchive` / `.ipa` on every push (great for compile + XCTest verification on Windows PRs; public repos get free macOS minutes, private repos consume GitHub Actions minutes).

---

## 2. Free Workflow vs Paid Apple Developer Membership

| Goal | Free Apple Account | Paid Apple Developer Program (\$99/year) |
| --- | --- | --- |
| Compile SwiftUI & run `XCTest` on Cloud macOS Simulator | Yes (GitHub Actions / Codemagic) | Yes |
| Install `.ipa` on physical iPhone 17 (sideloading) | Limited (7-day expiry via Xcode/AltServer/Sideloadly on a Mac or local helper; **no APNs push**) | **Yes (1-year provisioning / Ad-Hoc / TestFlight)** |
| **APNs Remote Push Notifications** | **No** (Apple requires paid Developer Program for Push Notifications capability) | **Yes** |
| **TestFlight Distribution** | **No** | **Yes (90-day builds, OTA install on iPhone 17)** |

**Summary:** You can build and run all automated SwiftUI compile/unit checks for **free** during development, but **to receive real APNs push notifications and install seamlessly via TestFlight onto your iPhone 17 without 7-day re-signing, a paid Apple Developer membership (\$99/yr) is required.**

---

## 3. Apple Signing, Provisioning & Device Registration

When ready for physical device deployment on iPhone 17:
1. **Bundle Identifier:** Register `com.athercharge90.ios` (or your unique reverse-DNS ID) in Apple Developer Portal with **Push Notifications** and **Background Modes** (`fetch`, `processing`) enabled.
2. **Device Registration (for Ad-Hoc / Development builds):** Connect iPhone 17 or read its **UDID** (from Apple Devices app on Windows or Finder on Mac) and register it under *Certificates, Identifiers & Profiles -> Devices*.
3. **Certificates & Profiles:**
   - Generate an **Apple Distribution** (for TestFlight/Ad-Hoc) or **Apple Development** certificate (`.p12` + password).
   - Generate an **APNs Auth Key (`.p8`)** in Apple Developer Portal -> Keys (gives `APNS_KEY_ID`, `APNS_TEAM_ID`, and `.p8` file for the NestJS backend).
   - Create an **App Store** (for TestFlight) or **Ad-Hoc** provisioning profile including your iPhone 17 UDID.
4. **Codemagic Secrets:** Upload the `.p12`, `.mobileprovision`, or App Store Connect API key into Codemagic environment variables (`codemagic.yaml` in Phase 7).

---

## 4. Exact Cloud macOS Build Commands (Executed by Codemagic / GitHub Actions)

```bash
# Run on macOS runner (not Windows)
brew install xcodegen
cd mobile/AtherCharge90
xcodegen generate

# Run unit tests on iOS Simulator
xcodebuild test \
  -project AtherCharge90.xcodeproj \
  -scheme AtherCharge90 \
  -destination 'platform=iOS Simulator,name=iPhone 16'

# Build Release Archive (signed when Codemagic credentials are present)
xcodebuild archive \
  -project AtherCharge90.xcodeproj \
  -scheme AtherCharge90 \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath build/AtherCharge90.xcarchive
```

---

## 5. TestFlight Installation on iPhone 17

1. Connect App Store Connect API Key to Codemagic.
2. Trigger the `ios-release` workflow in Codemagic.
3. Codemagic signs `AtherCharge90.ipa` and uploads it to App Store Connect.
4. Install the **TestFlight** app from the App Store on your iPhone 17 and accept the internal tester build.
