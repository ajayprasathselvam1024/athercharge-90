# Deployment & Operations Guide (No AWS Required — Netlify-Style Git-Push & Docker)

## 1. Why Netlify Alone Cannot Host the Backend

You may already use **Netlify** for frontend web apps, and while Netlify is excellent for static sites and short-lived serverless functions, it **cannot** host the AtherCharge 90 backend directly because:
1. **24/7 Background Scheduler Required:** Monitoring your Ather Rizta Z battery every 30 seconds overnight requires a continuously running NestJS process (`@nestjs/schedule`). Netlify Functions time out after ~10–26 seconds and do not run persistent cron loops.
2. **MySQL Database Required:** Netlify does not host a persistent MySQL server for Prisma ORM.

> [!TIP]
> **Best Netlify-Style Workflow (No AWS Needed):** Use a Git-push PaaS that works just like Netlify (connect GitHub -> auto-deploy) and runs Docker/Node 24/7, paired with a managed MySQL database.

---

## 2. Recommended No-AWS Hosting Options

### Option A: Railway (Closest to Netlify Experience)
- **Why:** Connect your GitHub repo (`backend/` root directory), paste environment variables, and push to deploy—just like Netlify. Runs 24/7 without sleeping and includes one-click **MySQL** in the same project.
- **Cost:** Hobby plan ~\$5/month (includes compute + MySQL).
- **Setup:**
  1. Create a Railway project from your GitHub repo with **Root Directory** = `backend`.
  2. Add a **MySQL** service inside the same Railway project; link `DATABASE_URL` automatically.
  3. Build Command: `npm ci && npx prisma generate && npm run build`
  4. Start Command: `npx prisma migrate deploy && npm run start:prod`
  5. Railway provides an automatic `https://<your-app>.up.railway.app` TLS URL for your iPhone 17 app.

### Option B: Fly.io or Koyeb + Free Managed MySQL (Aiven / TiDB Serverless)
- **Why:** Runs the `backend/Dockerfile` 24/7 with HTTPS included, no AWS account needed.
- **Database:** Create a free MySQL 8 instance on **Aiven** (free tier MySQL) or **TiDB Cloud Serverless** (MySQL-compatible), and copy its connection string into `DATABASE_URL`.
- **Important Note on Render Free Tier:** Render's free Web Service spins down after 15 minutes of inactivity, which would pause overnight battery monitoring unless upgraded to Render's always-on tier (~\$7/mo) or kept on an always-on host like Railway/Fly.io/VPS.

### Option C: Optional Netlify Usage (Web Status Page / Docs)
- If you want to use your existing **Netlify** account, you can host a lightweight static web status dashboard or project landing page on Netlify that talks to your NestJS HTTPS API (`https://<backend-host>/api`). Your iPhone 17 SwiftUI app connects directly to the NestJS HTTPS URL.

---

## 3. Health Checks & Monitoring

- `GET /api/health` verifies:
  1. Process liveness
  2. MySQL `SELECT 1` connectivity
  3. Active `AtherProvider` mode (`mock` vs `experimental_cerberus`) and `ATHER_ENABLE_REAL_CUTOFF` flag
  4. Scheduler status and last poll timestamp

---

## 4. Database Migrations & Backups

```bash
# Apply pending Prisma migrations in any environment
npx prisma migrate deploy

# Create a compressed MySQL backup (Docker or managed MySQL)
mysqldump -h <host> -P <port> -u <user> -p<password> <database> | gzip > backup_$(date +%Y%m%d_%H%M%S).sql.gz
```
