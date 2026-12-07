# Container deployment (configuration only)

**Untested.** No Docker or Compose command was run on the laptop. Image build, native modules, volume ownership, startup, health check, shutdown and restore remain unverified. This incomplete app is not ready for production or internet exposure. Migration and routes are still under active development; review and finalize the `drizzle/` migration before using real data. Upload storage and backup/restore are not implemented.

## Design

- One Node 24 process in one container, built with adapter-node and pnpm frozen lockfile. Runtime user is `node` (UID/GID 1000 in the official image); root filesystem is read-only, with writable tmpfs and two persistent volumes. Native modules are installed for the same Node and Debian libc family as runtime.
- `wedding_data` stores `/app/data/wedding.db` and its SQLite WAL/SHM files. `wedding_uploads` stores private files outside the public static tree. Local named volumes are expected to use local disk; do not use NFS, SMB or cloud-synced storage. Run **only one instance**, with no overlapping old/new process or replica pointing at the database.
- New empty named volumes normally receive ownership from the image directories. Existing volumes may retain incompatible ownership; verify UID 1000 can write and restrict host access before starting. Named volumes are not encrypted and host administrators can read them. Do not publish or directly serve uploads.
- Compose publishes port 3000 on host loopback only. `APP_ORIGIN` is required at Compose interpolation and also sets adapter-node `ORIGIN`; use the exact externally visible origin, including scheme and port. Configure a trusted HTTPS reverse proxy or tunnel to connect locally; don't trust arbitrary forwarded headers. Production cookies require HTTPS. Do not expose this unfinished app publicly.
- The health check tests only whether a TCP listener accepts connections. It does **not** check HTTP, migrations, database, authorization, or readiness; replace it with a dedicated non-sensitive database-aware endpoint when implemented. Restart policy and a 30-second stop grace period are configured; graceful shutdown has not been verified.
- No credentials are embedded in the image or Compose file. Compose does not forward setup secrets; current setup endpoint is disabled. When implemented, provide secrets through an appropriate protected runtime mechanism, never build args, image layers, committed files, or logs. `.env` is excluded from build context; Compose may read a local `.env` for interpolation, which must be protected and uncommitted.

## Future deployment on an authorized server only

After app and migrations are complete and approved:

1. Install supported Docker Engine and Compose on the authorized server. Check that local disk has sufficient space, access controls, and tested backup storage. Do not run these steps on the laptop.
2. In the app directory, set `APP_ORIGIN` in a protected local `.env` or deployment environment. Do not copy local development database, uploads or secrets into the build context. Review `.dockerignore`; it excludes common secret and data paths but cannot identify every possible secret filename. Do not place credentials or personal files elsewhere in the context.
3. Build and start once: `docker compose up -d --build`. Do not scale the service. Check logs and health, then verify permissions, migration outcome, authentication, private file access and origin handling over HTTPS. A TCP healthy status alone is not acceptance.
4. For updates, take and verify a consistent backup first; stop the old instance before starting the replacement. Check migrations and rollback compatibility before proceeding. Never assume a downgraded image can read an upgraded schema.

## Backup and recovery

No automated backup or restore exists yet. Use SQLite Online Backup API or `VACUUM INTO` for a consistent database snapshot; do not copy only the live database while WAL is active. Coordinate database and uploads snapshots, keep backups outside the live volumes, protect and copy them to another physical disk or encrypted offsite storage. Test integrity and a full restore on an isolated instance. Before restoring, stop the application, restore matching database and upload snapshots, set restrictive ownership and permissions, then start and smoke-test. Do not delete named volumes during routine updates; removing them deletes persistent data.

## Validation performed without Docker

- `pnpm exec prettier --check docker-compose.yml docs/DOCKER.md`: passes, so the Compose file is valid YAML under a real parser and the docs match repo formatting.
- `node --check` on the health-check script: passes. Run locally, the probe exits 0 when something listens on the port and 1 when nothing does.
- A structural lint script checked: single service, named volumes for `/app/data` and `/app/uploads`, loopback-only port binding, health check, restart policy, stop grace period, read-only rootfs, `cap_drop`, `no-new-privileges`, no literal secrets, interpolated vars documented in `.env.example`, four build stages, non-root `USER`, frozen prod install, `CMD` matching the start script, no toolchain in the runtime stage, and `.dockerignore` keeping build inputs while excluding local data.

These checks cover file syntax and intent only. No Docker or Docker Compose command was executed, so image build, Compose schema acceptance, native module binaries, volume ownership, startup, migration, health check and shutdown are unverified. Do not record this configuration as validated until it runs on an authorized server.
