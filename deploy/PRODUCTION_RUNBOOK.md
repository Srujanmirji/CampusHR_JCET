# CampusHR Production Operations, Backup & Launch Runbook

This runbook closes the operational documentation gaps for **OPS-02, OPS-03, OPS-04, and OPS-05** ahead of institutional launch. Keep production credentials, Railway tokens, and database URLs strictly outside Git.

---

## 1. Branch Protection & CI Release Gate (`OPS-03`)

`.github/workflows/quality.yml` runs the `verify` job on every PR and push to `main`:
- `npm ci`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run test:db --workspace @campushr/api`
- `npm test --workspace @campushr/mobile`
- `npm run staging:check`
- `npm run build`

`.github/workflows/deploy.yml` deploys `main` to Railway production only after `CampusHR quality` succeeds on `main`.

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

## 2. Health, Readiness & Promotion Verification (`OPS-02`)

| Endpoint | Purpose | Expected when DB is up | Expected when DB is down |
|---|---|---|---|
| `GET /api/v1/health` | Process liveness | `200 OK` | `200 OK` |
| `GET /api/v1/ready` | DB-backed readiness (used by Railway `healthcheckPath`) | `200 OK` | `503 Service Unavailable` (no raw DB errors) |

### Post-Deploy Smoke Check
After every staging or production deployment, run:

```bash
node scripts/staging/smoke.mjs https://<target-host>
```

Confirm:
1. `/api/v1/ready` returns `200`
2. `/login` returns `200` with `X-Robots-Tag: noindex, nofollow`
3. Unknown paths (e.g. `/nonexistent-route`, `/sitemap.xml`) return `404`
4. Unauthenticated `/api/v1/auth/me` returns `401`
5. Direct `/uploads/documents/*` returns `404`

---

## 3. Backup & Restore Procedure (`OPS-04`)

CampusHR stores persistent state in two coupled stores that **must be backed up and restored together**:
1. **PostgreSQL database** (`DATABASE_URL`)
2. **Private uploaded documents volume** (`DOCUMENTS_DIR=/data/documents`, mounted at `/data`)

### Target Recovery Objectives (Confirm with JCET)
- **RPO (Recovery Point Objective):** ≤ 24 hours (daily automated snapshots before business hours)
- **RTO (Recovery Time Objective):** ≤ 2 hours (restore DB + volume + smoke verification)

### Coordinated Backup Procedure
```bash
export BACKUP_STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
export BACKUP_DIR="./campushr-backup-${BACKUP_STAMP}"
mkdir -p "${BACKUP_DIR}"

# 1. Logical PostgreSQL dump (custom format, compressed)
pg_dump --format=custom --no-owner --no-privileges \
  --file="${BACKUP_DIR}/campushr.pgdump" \
  "${DATABASE_URL}"

# 2. Private documents archive (run inside or via Railway volume snapshot/SSH)
tar -czf "${BACKUP_DIR}/documents.tar.gz" -C "${DOCUMENTS_DIR}" .

# 3. Record integrity checksums
shasum -a 256 "${BACKUP_DIR}/campushr.pgdump" "${BACKUP_DIR}/documents.tar.gz" \
  > "${BACKUP_DIR}/SHA256SUMS.txt"
```

Store encrypted backup archives in institution-controlled object storage with at least 30 days retention (or longer per JCET HR retention policy).

### Isolated Restore Drill (Required Before Launch)
Never run restore drills against production. Use a disposable PostgreSQL instance and temporary directory:

```bash
# 1. Verify archive integrity
shasum -a 256 -c "${BACKUP_DIR}/SHA256SUMS.txt"

# 2. Restore PostgreSQL into an empty isolated database
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="${ISOLATED_DATABASE_URL}" \
  "${BACKUP_DIR}/campushr.pgdump"

# 3. Restore private documents into an isolated directory
mkdir -p "${ISOLATED_DOCUMENTS_DIR}"
tar -xzf "${BACKUP_DIR}/documents.tar.gz" -C "${ISOLATED_DOCUMENTS_DIR}"

# 4. Verify schema migrations match the restored database
DATABASE_URL="${ISOLATED_DATABASE_URL}" npx --prefix backend prisma migrate status

# 5. Verify DB Document records match restored files on disk
DATABASE_URL="${ISOLATED_DATABASE_URL}" psql "${ISOLATED_DATABASE_URL}" \
  -c "SELECT count(*) AS document_rows FROM \"Document\";"
ls -1 "${ISOLATED_DOCUMENTS_DIR}" | wc -l
```

Record the drill date, elapsed RTO, row/file counts, and operator name in the release sign-off log.

### Rollback Procedure
1. **Application-only regression (no destructive DB migration):** Roll back to the previous healthy Railway deployment in the Railway dashboard or via CLI, then re-run `node scripts/staging/smoke.mjs`.
2. **Migration regression:** Put the service in maintenance mode, restore the pre-deploy PostgreSQL snapshot + matching `/data/documents` backup, deploy the previous commit SHA, and verify `/api/v1/ready`.

---

## 4. Monitoring, Alerting & Ownership (`OPS-05`)

### Minimum Launch Monitoring
- **Uptime & Readiness Monitor:** External HTTP monitor polling `GET https://<prod-host>/api/v1/ready` every 60 seconds; alert on non-200 for 2 consecutive minutes.
- **Railway Resource Alerts:** Alert on container OOM/restarts, PostgreSQL disk > 80%, and `/data` volume > 80%.
- **Error Tracking:** Review Railway logs daily during pilot; watch for `5xx` spikes, failed password-reset relays, and document expiry worker warnings.

### Institutional & Technical Ownership Sign-Off (Fill Before Launch)
| Area | Primary Owner | Backup Owner | Contact / Escalation |
|---|---|---|---|
| Railway / PostgreSQL / Backups | _TBD_ | _TBD_ | _TBD_ |
| Android APK Signing & EAS Distribution | _TBD_ | _TBD_ | _TBD_ |
| Password Recovery Provider (Resend / Relay) | _TBD_ | _TBD_ | _TBD_ |
| JCET HR Data Governance & Helpdesk | _TBD_ | _TBD_ | _TBD_ |

---

## 5. Dependency Security Disposition (`SEC-06`)

- **Server / Production Runtime:** `0 critical`, `0 high` vulnerabilities.
- **Remaining Build-Time Advisory:** `minimatch` (moderate, via `@expo/fingerprint` inside `expo` CLI/mobile tooling only — not loaded by the Node/Express API server or web bundle). Tracked for upgrade when moving to the next Expo SDK major version.
