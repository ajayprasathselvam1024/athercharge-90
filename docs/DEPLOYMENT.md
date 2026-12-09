# Deployment & Operations Guide (Inexpensive Personal Setup)

## 1. Cost-Effective Architecture

For a single-scooter personal automation system, avoid managed Kubernetes (EKS), RDS Multi-AZ, or NAT Gateways. Run the NestJS backend and MySQL 8 in Docker Compose on a single small instance:
- **AWS Lightsail (1–2 GB RAM, ~\$5–\$10/month)** or **AWS EC2 `t4g.small` / `t3.small`** behind **Caddy** or **Nginx** (automatic Let's Encrypt HTTPS) or **Cloudflare Tunnel**.

---

## 2. Container & Runtime Architecture

- `athercharge-mysql`: MySQL 8.0 with named persistent volume (`mysql_data`), healthcheck (`mysqladmin ping`), and automated `mysqldump` cron backups.
- `athercharge-backend`: Multi-stage Node 20 Alpine Docker image running compiled NestJS (`dist/main.js`), executing `npx prisma migrate deploy` cleanly before startup, exposing `GET /api/health`.

---

## 3. Health Checks & Monitoring

- `GET /api/health` checks:
  1. Process liveness
  2. MySQL `SELECT 1` latency
  3. Scheduler loop heartbeat timestamp
  4. Active `AtherProvider` mode (`mock` vs `experimental_cerberus`) and `ATHER_ENABLE_REAL_CUTOFF` flag

---

## 4. Database Migrations & Backups

```bash
# Apply pending Prisma migrations in production
docker compose exec backend npx prisma migrate deploy

# Create compressed MySQL backup
docker compose exec mysql sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' | gzip > "backup_$(date +%Y%m%d_%H%M%S).sql.gz"
```

Rotate daily backups locally or push encrypted archives to an S3 bucket with a 30-day lifecycle policy.
