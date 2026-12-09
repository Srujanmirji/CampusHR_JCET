# System architecture

```text
Web and PWA ── same-origin HTTPS ─┐
Expo native ── HTTPS / Socket.IO ─┴── Express ── Prisma ── PostgreSQL
                                        │
                                        ├── private document directory
                                        └── background notification workers
```

Express serves the built web SPA, the versioned API and the Socket.IO endpoint.
The browser uses an HttpOnly refresh cookie. Native clients use the platform
credential store. API authorization applies permission and record scope before
accessing institutional data.

PostgreSQL stores staff and workflow data and document metadata. Protected
document routes manage the file bytes in a private directory. Deployments need
a persistent mount and a restore procedure that preserves the database and
files together. Provider integrations for email and push depend on environment
configuration.

See [setup](../SETUP.md) for local startup and
[staging operations](../deploy/staging/README.md) for hosted checks.
