# CampusHR setup

The project uses the documented stack: React + Vite for the web app, Express +
Prisma + PostgreSQL for the API, and Expo for the mobile app. Web and mobile share
one API and one database.

## Install

Use Node 24 and npm 11. Install all three workspaces from the project root:

```sh
nvm use
npm ci
cp -n .env.example .env
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
cp -n mobile/.env.example mobile/.env
```

Real `.env` files are git-ignored; never commit them. In a new checkout:

- Set `POSTGRES_PASSWORD` in the root `.env` and use the same password in
  `backend/.env`'s `DATABASE_URL`.
- Generate the access-token secret (at least 32 characters) with
  `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and set it
  as `JWT_ACCESS_SECRET` in `backend/.env`.

## Database

Start PostgreSQL with Docker (`npm run db:up`), or without Docker using Prisma's
local server: `npx prisma dev --name campushr -d` in `backend/`, then put the URL
it prints into `backend/.env` as `DATABASE_URL`.

Apply migrations and create the roles and first Super Admin:

```sh
npm run db:migrate                 # development: apply and create migrations
npm run db:deploy --workspace @campushr/api   # production: apply only
SEED_ADMIN_EMAIL=you@jcethbl.edu.in SEED_ADMIN_PASSWORD='12+ characters' \
  npm run db:seed --workspace @campushr/api
```

The seed is safe to rerun: it adds missing roles, permissions and default
grants (`product/USER_ROLES.md`) and never changes an existing user's password.
To create the demo logins listed in `backend/src/database/seed.ts`, point
`DATABASE_URL` at a disposable local PostgreSQL database and set
`NODE_ENV=development` (or `test`), `SEED_ALLOW_DEMO=true`, and
`SEED_DEMO_PASSWORD` to a password that meets the new-password rules. The guard
accepts only loopback destinations and the `schema` and `sslmode` query keys.
For institutional administration, seed individually owned accounts with
`SEED_DEMO_PASSWORD` unset.
Rerun it after pulling changes to the permission matrix.

## Run

In separate terminals:

```sh
npm run dev:api      # http://localhost:4000/api/v1/health
npm run dev:web      # http://localhost:5173
npm run dev:mobile   # Expo Go or a simulator/emulator
```

- **Web:** sign in with the account created by `npm run db:seed` (the API must be
  running). Workspace routes fetch data from the configured API. Mock scenarios
  in the browser checks use separate synthetic data.
- **API:** sign-in endpoints are under `/api/v1/auth` (see
  `backend/API_ENDPOINTS.md`). The health endpoint reports process liveness,
  and `/api/v1/ready` checks PostgreSQL connectivity.
- **Mobile on a physical phone:** replace `localhost` in `mobile/.env` with your
  computer's LAN IP.

## Mobile push notifications

Local notifications work in Expo Go. Remote push (sent from the API) needs:

1. An EAS project ID: run `npx eas init` in `mobile/`.
2. Android: a development build (`npx eas build --profile development --platform android`)
   and a Firebase project. Expo Go no longer supports remote push on Android.

For iPhone installation and browser testing, follow the [PWA checklist](tasks/FRONTEND_TASKS.md#fe-016-iphone-pwa).

## Checks

```sh
npm run typecheck
npm run lint
npm run test
npm run build
npm run db:validate
npm run format:check
```

Browser checks need the web dev server running and Playwright available
(`PLAYWRIGHT_MODULE` can point at an installed Playwright module):

```sh
npm run check:preview --workspace @campushr/web   # login, leave → substitution workflow
npm run check:phase3 --workspace @campushr/web    # dashboard, module pages, reset
```

Database tests (employees, departments, timetable, access limits) run against
a real PostgreSQL:

```sh
npm run test:db --workspace @campushr/api
```

By default this starts a throwaway **in-memory** PostgreSQL (PGlite), applies
the migrations, runs the tests and discards it. No Docker, nothing on disk.

To use your own server instead, set `TEST_DATABASE_URL`. That database is
**wiped first**, so it must be on a different server (host or port) from
`DATABASE_URL`; the runner refuses otherwise. A different database name on the
same server is not enough: `prisma dev` serves a single database whatever name
you ask for.

Mobile bundles:

```sh
cd mobile
npx expo install --check
npx expo export --platform android
```

## Known issues

- `npm audit` reports 39 advisories (28 high, 11 moderate) in Expo/Metro, the
  Prisma CLI and shadcn tooling. The fixes it proposes are incompatible SDK
  downgrades. Recheck before deployment.
- The web app's main bundle is 689 KB (201 KB gzipped); pages load as separate
  chunks.
- Physical Android acceptance is tracked in [MB-010](tasks/MOBILE_TASKS.md#mb-010-android-release).
- Auth follow-up: expired `refresh_sessions` rows need a periodic purge job.

## Deployment (Railway)

One Railway service runs the API and serves the built web app from the same
address, next to the Railway PostgreSQL. Same address means the
`SameSite=Strict` refresh cookie works without a custom domain.
`.railway/railway.ts` (Railway infrastructure-as-code, `railway` package) holds
the build (`npm run build`) and start (`npm start`: apply migrations, then
start) commands and the health check (`/api/v1/health`). Preview a change with
`railway config plan`, then `railway config apply`; deploy with
`railway up -s campushr`. Variables stay managed in Railway, not in the file.

Service variables:

| Variable            | Value                                                     |
| ------------------- | --------------------------------------------------------- |
| `NODE_ENV`          | `production`                                              |
| `DATABASE_URL`      | `${{Postgres.DATABASE_URL}}` (private network)            |
| `JWT_ACCESS_SECRET` | a random value of at least 32 characters                  |
| `CORS_ORIGIN`       | the service's public URL, e.g. `https://….up.railway.app` |
| `VITE_API_URL`      | `/api/v1` (read when the web app is built)                |

After the first deploy, create the Super Admin once from your machine, with
`DATABASE_URL` in `backend/.env` set to the database's public (TCP proxy) URL:
`SEED_ADMIN_EMAIL=… SEED_ADMIN_PASSWORD=… npm run db:seed --workspace @campushr/api`.
The private `${{Postgres.DATABASE_URL}}` only resolves inside Railway.

## Launch acceptance

- **Storage:** Document upload and preview use a private directory. Set
  `DOCUMENTS_DIR` to an absolute path on a persistent private volume when
  hosting it. Back up and restore volume contents with matching database
  metadata. See [staging storage and verification](deploy/staging/README.md).
- **Workflow policy:** Review leave, attendance and workload settings with HR
  before onboarding. Confirm the approved channel for leave evidence and staff
  support.
- **Auth:** The production refresh cookie is `SameSite=Strict`. Railway serves
  the web app and API from one origin. Review cookie, CORS and realtime settings
  before splitting hosts. Auth rate limits currently use process-local state.
- **Recovery:** If enabling self-service reset, configure and verify a supported
  email provider. Otherwise provide the approved staffed fallback.
