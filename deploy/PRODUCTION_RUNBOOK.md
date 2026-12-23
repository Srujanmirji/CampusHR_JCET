# CampusHR Production Operations, Backup & Launch Runbook

This runbook documents the production architecture, deployment gates, backup/restore drill, rollback workflow, and operational ownership for **Vercel (Web + Serverless Express API) + Railway PostgreSQL** ahead of institutional launch at JCET Hubballi. Keep all production secrets, Railway credentials, and API keys strictly outside Git.

---

## 1. Branch Protection & CI Release Gate (`OPS-03`)

`.github/workflows/quality.yml` runs the `verify` job on every pull request and push to `main`:
- `npm ci`
- `npm run lint`
- `npm run format:check`
- `npm run typecheck`
- `npm test` (168+ API unit & contract tests)
- `npm run test:db --workspace @campushr/api` (57 PostgreSQL integration tests with enforced non-zero exit status)
- `npm run test:all --workspace @campushr/mobile` (148+ mobile unit & security tests)
- `npm run build`

Once `Srujanmirji/CampusHR_JCET` is connected in Vercel (**Settings → Git**), merges to `main` build and deploy automatically to Production, running `prisma migrate deploy` only when `VERCEL_ENV === 'production'` (`scripts/vercel-build.mjs` fails fast if `DATABASE_URL` is missing or points to localhost).

### Enable `main` Branch Protection on GitHub
Run once as a repository admin (or configure under **Settings → Branches → Branch protection rules**):

```bash
gh api --method PUT repos/Srujanmirji/CampusHR_JCET/branches/main/protection \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["verify"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "required_approving_review_count": 1
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
EOF
```

---

## 2. Production Environment Variables & Vercel Configuration

Set Node.js Version to **`24.x`** in **Vercel → Settings → General**, align `regions` in `vercel.json` with the nearest region to Railway PostgreSQL, and configure these **Production** variables:

| Variable | Required | Purpose |
| --- | :---: | --- |
| `DATABASE_URL` | Yes | Railway PostgreSQL **public TCP proxy** URL (`postgresql://...proxy.rlwy.net:...`) |
| `JWT_ACCESS_SECRET` | Yes | Random 32+ character secret signing short-lived access JWTs |
| `CORS_ORIGIN` | Yes | Exact production HTTPS origin (e.g., `https://campushr-jcet.vercel.app` or `https://hr.jcethbl.edu.in`) |
| `VITE_API_URL` | Yes | `/api/v1` (same-origin path for `SameSite=Strict` refresh cookies) |
| `CRON_SECRET` | Recommended | 16+ char secret authorizing Vercel's daily `GET /api/v1/cron/cleanup` job (`0 21 * * *` UTC / `02:30 IST`) |
| `RESEND_API_KEY` | Recommended | Live Resend API key for password reset OTPs and notification emails |
| `RESEND_FROM` | Recommended | Verified JCET sender (e.g., `CampusHR JCET <noreply@jcethbl.edu.in>`) |
| `PASSWORD_RESET_ENABLED` | Optional | Set `true` once `RESEND_API_KEY` and DNS-verified `RESEND_FROM` are active |
| `ESSL_ALLOWED_SNS` | Optional | Comma-separated campus eSSL ADMS terminal serial numbers (`/iclock/*`) |
| `BIOMETRIC_SYNC_SECRET` | Optional | Secret header for LAN biometric bridge (`POST /api/v1/attendance/biometric/sync`) |
| `MIN_MOBILE_VERSION` | Optional | Minimum supported Android APK semver (default `1.0.0`) |
| `MOBILE_APK_URL` | Optional | HTTPS download link surfaced in the mobile update banner when an APK is outdated |

### Vercel Firewall Auth Rate Limit (`SEC-04`)
Because serverless instances maintain per-instance memory, add a **Vercel Firewall** rule on Request Path starting with `/api/v1/auth/` (`20 requests / 60 seconds` per IP → `Throttle 429`).

---

## 3. Health, Readiness & Post-Deploy Smoke Check (`OPS-02`)

| Endpoint | Purpose | Expected when DB is up | Expected when DB is down |
| --- | --- | --- | --- |
| `GET /api/v1/health` | Function liveness | `200 OK` | `200 OK` |
| `GET /api/v1/ready` | DB-backed readiness (`SELECT 1`, 3s timeout) | `200 OK` | `503 Service Unavailable` (no raw DB errors) |
| `GET /api/v1/app-version` | Mobile APK minimum-version policy | `200 OK` | `200 OK` |

After every staging/preview or production deployment, run:

```bash
node scripts/staging/smoke.mjs https://<target-host>
```

Confirms:
1. `/api/v1/health` (`200 ok`) and `/api/v1/ready` (`200 ready`)
2. `/api/v1/auth/me` and `/api/v1/employees` return `401`
3. `/api/v1/documents`, `/does-not-exist`, and `/uploads/documents/*` return `404`
4. `/login` returns `200` HTML with `X-Robots-Tag: noindex, nofollow`

---

## 4. Database Backup, Isolated Restore Drill & Rollback (`OPS-04`)

All persistent institutional state resides in **Railway PostgreSQL** (in-app document file uploads were removed in the December 2026 Vercel migration).

### Target Recovery Objectives (Confirm with JCET)
- **RPO (Recovery Point Objective):** ≤ 24 hours (Railway automated daily snapshots + daily encrypted `pg_dump`)
- **RTO (Recovery Time Objective):** ≤ 1 hour (restore PostgreSQL dump + Vercel alias rollback + smoke check)

### Logical Backup Procedure
```bash
export BACKUP_STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
export BACKUP_DIR="./campushr-backup-${BACKUP_STAMP}"
mkdir -p "${BACKUP_DIR}"

pg_dump --format=custom --no-owner --no-privileges \
  --file="${BACKUP_DIR}/campushr.pgdump" \
  "${DATABASE_URL}"

shasum -a 256 "${BACKUP_DIR}/campushr.pgdump" > "${BACKUP_DIR}/SHA256SUMS.txt"
```

Store encrypted backup archives in institution-controlled cloud storage with ≥ 30 days retention per JCET HR policy.

### Isolated Restore Drill (Required Before Real Staff Onboarding)
Never run restore drills against production. Use an isolated disposable PostgreSQL database (`ISOLATED_DATABASE_URL`):

```bash
shasum -a 256 -c "${BACKUP_DIR}/SHA256SUMS.txt"

pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="${ISOLATED_DATABASE_URL}" \
  "${BACKUP_DIR}/campushr.pgdump"

DATABASE_URL="${ISOLATED_DATABASE_URL}" npx --prefix backend prisma migrate status
DATABASE_URL="${ISOLATED_DATABASE_URL}" psql "${ISOLATED_DATABASE_URL}" \
  -c "SELECT count(*) AS employees FROM employees; SELECT count(*) AS users FROM users;"
```

Record the drill date, elapsed RTO, row counts, and operator name in the release sign-off log.

### Rollback Procedure
1. **Application-only regression (no destructive DB migration):** Promote the previous healthy production deployment via **Vercel Dashboard → Deployments → Instant Rollback**, then run `node scripts/staging/smoke.mjs https://<prod-host>`.
2. **Migration regression:** Pause writes, restore the pre-deploy `campushr.pgdump` backup into Railway PostgreSQL, roll back the Vercel production alias to the matching commit, and verify `/api/v1/ready`.

---

## 5. Monitoring, Alerting & Ownership (`OPS-05`)

- **Uptime & Readiness Monitor:** Poll `GET https://<prod-host>/api/v1/ready` every 60 seconds; alert on non-`200` for 2 consecutive checks.
- **Error Retention:** Vercel Hobby retains function logs for ~30–60 minutes; connect Sentry (or log drain) so `5xx` errors survive beyond 1 hour.
- **Database Health:** Enable Railway PostgreSQL disk (>80%) and memory/connection alerts.

### Institutional & Technical Ownership Sign-Off (Fill Before Go-Live)
| Area | Primary Owner | Backup Owner | Contact / Escalation |
| --- | --- | --- | --- |
| Vercel + Railway PostgreSQL + Backups | _TBD_ | _TBD_ | _TBD_ |
| Android APK Signing & EAS Distribution | _TBD_ | _TBD_ | _TBD_ |
| Password Recovery Provider (Resend) | _TBD_ | _TBD_ | _TBD_ |
| JCET HR Data Governance & Helpdesk | _TBD_ | _TBD_ | _TBD_ |

---

## 6. Dependency Security Disposition (`SEC-06`)

Checked 23 December 2026. Advisories change daily, so re-run `npm audit` before each release.

- **Web & API (`npm audit --omit=dev`):** `0 critical`; `2 high` entries that share one cause: `mysql2`, pulled in by the `prisma` CLI. CampusHR connects only to PostgreSQL and never loads the MySQL driver. The only offered fix is a Prisma 8 pre-release, so revisit it once a patched stable release ships.
- **Mobile build tooling:** the remaining advisories come from the Expo CLI (`plist`, `minimatch`) and run only on the build machine. They clear with a future Expo SDK update.
