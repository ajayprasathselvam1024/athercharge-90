# Windows Local Development Setup (Google Antigravity)

> [!NOTE]
> All backend, database, Docker, and SwiftUI source development happens locally on your Windows laptop. Compiling and signing the iOS binary requires macOS/Xcode, which is handled via Cloud macOS (Codemagic or GitHub Actions) — see [IOS_BUILD_GUIDE.md](IOS_BUILD_GUIDE.md).

---

## 1. Prerequisites on Windows

1. **Node.js 20 LTS** (`v20.13.1` verified)
2. **Docker Desktop for Windows** (`v25+` verified, WSL 2 backend recommended)
3. **Git for Windows** (`v2.43+` verified)
4. **Google Antigravity IDE**

---

## 2. Backend & MySQL Setup (Windows PowerShell)

```powershell
# 1. Navigate to repository root
cd "C:\Users\Ajay Prasath\.gemini\antigravity\scratch\athercharge-90"

# 2. Copy environment template
Copy-Item .env.example .env

# 3. Start MySQL 8 container (Phase 2+)
docker compose up -d mysql

# 4. Install backend dependencies & run migrations (Phase 2+)
cd backend
npm install
npx prisma migrate dev
npx prisma db seed
npm run start:dev
```

---

## 3. Verifying Local Services on Windows

- **Swagger API Docs:** `http://localhost:3000/api/docs`
- **Health Endpoint:** `http://localhost:3000/api/health`
- **Automated Tests:**
  ```powershell
  cd backend
  npm test
  npm run test:e2e
  ```

---

## 4. Connecting iPhone 17 to Local Backend on Windows (During Testing)

1. Ensure iPhone 17 and Windows laptop are on the same trusted Wi-Fi network (or use an HTTPS tunnel such as Cloudflare Tunnel / Tailscale for TLS).
2. Allow TCP port `3000` (or reverse proxy HTTPS port) in Windows Defender Firewall for Private networks.
3. Point the iOS app's backend base URL setting to your machine's LAN/tunnel HTTPS endpoint.
