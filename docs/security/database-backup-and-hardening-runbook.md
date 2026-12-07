# SWIFT Database Security, Role Separation & Encrypted Backup Runbook (SIAA-138 / [SEC-02])

**Owner**: Infrastructure & Security Administration  
**Applies To**: Production & Staging PostgreSQL / Supabase Deployments  
**Related Controls**: SIAA-137 (`[SEC-01]` RLS Hardening), SIAA-138 (`[SEC-02]` Least-Privilege Roles & TLS), SIAA-139 (`[SEC-03]` Fail-Fast Secret Management)

---

## 1. PostgreSQL Role Separation Matrix

Runtime workloads MUST NEVER connect as `postgres` or any superuser/admin role. All database access is partitioned across three dedicated non-superuser roles provisioned by `supabase/migrations/20261208010000_least_privilege_app_roles.sql`:

| Role | Login | Attributes | Permitted Scope | Prohibited Operations |
| :--- | :---: | :--- | :--- | :--- |
| `swift_app` | `LOGIN` | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS` | `SELECT/INSERT/UPDATE` on mutable domain tables; `SELECT/INSERT` on append-only audit/ledger tables; `EXECUTE` on 11 approved RPCs; `statement_timeout = 15s` | `DROP TABLE`, `ALTER TABLE`, `CREATE ROLE`, `DELETE`, `TRUNCATE`, `COPY ... TO PROGRAM`, `pg_read_server_files`, `BYPASSRLS`, `private.*` schema access |
| `swift_migrator` | `LOGIN` | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS` | CI/CD schema migrations (`CREATE` on `public`) executed exclusively from audited deployment pipelines | Runtime application connections, `COPY ... TO PROGRAM`, superuser escalation |
| `swift_backup` | `NOLOGIN` | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS` | Read-only `SELECT` on `public` tables for automated encrypted backups only | Interactive login (`NOLOGIN` by default), writes, DDL, ad-hoc workstation dumps |

### Provisioning Role Passwords (Out-of-Band)
SQL migrations NEVER contain plaintext passwords. During initial environment bootstrap (and quarterly rotation), an Infrastructure Administrator injects high-entropy credentials from the secrets manager over a local/bastion TLS session:

```sql
ALTER ROLE swift_app WITH PASSWORD '<secret-manager-generated-32-char-password>';
ALTER ROLE swift_migrator WITH PASSWORD '<secret-manager-generated-32-char-password>';
```

---

## 2. Mandatory TLS & Private Network Isolation

1. **Docker Network Boundary (`docker-compose.prod.yml`)**:
   - Only `strangler-gateway` (Nginx) publishes external host ports (`80`/`443`) on `swift-edge`.
   - `swift-backend` (`8080`) and `swift-postgres` (`5432`) publish **zero host ports** and communicate exclusively over `swift-internal` (`internal: true`).
2. **PostgreSQL TLS & HBA Enforcement (`infra/postgres/`)**:
   - `postgresql.prod.conf` enforces `ssl = on`, `ssl_min_protocol_version = 'TLSv1.2'`, and `password_encryption = 'scram-sha-256'`.
   - `pg_hba.prod.conf` places `hostnossl all all 0.0.0.0/0 reject` and `hostnossl all all ::/0 reject` at the top of the ruleset so any `sslmode=disable` connection is rejected immediately.
   - Remote TCP/IP logins for `postgres` are unconditionally rejected (`hostssl all postgres 0.0.0.0/0 reject`).
3. **Application Fail-Fast Validation**:
   - **Spring Boot** (`DatabaseSecurityPolicyValidator.java`) refuses to start in `prod`/`staging` if `DATABASE_USER` is a superuser role or `DATABASE_URL` omits `sslmode` / sets `disable`, `allow`, or `prefer`.
   - **Next.js / Prisma** (`lib/security/database-guard.ts` + `lib/prisma.ts`) enforces identical checks when `NODE_ENV === 'production'`.

---

## 3. Encrypted, Admin-Only Database Backup Policy (Dump Prevention)

### Explicit Prohibitions
- **No Ad-Hoc Local `pg_dump`**: Developers, support staff, and CI test runners are **strictly prohibited** from running `pg_dump`, `pg_dumpall`, or `COPY ... TO STDOUT` against production or staging databases to download dumps to local workstations.
- **No Unencrypted Dump Files**: Plaintext `.sql`, `.dump`, or `.bak` backups MUST NEVER be written to developer laptops, shared drives, or Git repositories (enforced by `.gitignore` and `pg_hba.prod.conf`).
- **No Application-Layer Bulk Dumps**: `swift_app` has `statement_timeout = '15s'`, `NOBYPASSRLS`, and no access to `pg_read_server_files` or `pg_execute_server_program`.

### Authorized Automated Backup Procedure (Admin-Only)
Legitimate disaster-recovery backups are executed ONLY by a scheduled, audited, non-interactive backup runner inside the private VPC/Docker network:

1. **Authentication**: Runner authenticates over mandatory TLS (`sslmode=verify-full`) using a short-lived admin backup credential bound to the private subnet (never exposed to `swift-edge` or developer VPNs).
2. **Streamed Encryption (Zero Plaintext Disk Writes)**: Pipe `pg_dump --format=custom --no-owner --no-acl` directly into `age` or KMS envelope encryption (`gpg --encrypt` / AWS KMS / GCP KMS) so plaintext SQL never touches ephemeral disk:
   ```bash
   PGSSLMODE=verify-full pg_dump \
     --host=swift-postgres \
     --port=5432 \
     --dbname=postgres \
     --format=custom \
     --no-owner \
     --no-acl \
   | age -r "$BACKUP_PUBLIC_KEY" \
   > "/var/backups/swift/swift-prod-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
   ```
3. **Immutable Encrypted Storage & Retention**:
   - Upload the `.dump.age` artifact immediately to private, versioned, SSE-KMS encrypted object storage with Object Lock (WORM) enabled.
   - Delete local ephemeral artifacts immediately after checksum verification (`sha256sum`).
   - Retain daily backups for 30 days and monthly snapshots for 12 months.
4. **Audit Trail & Restore Drills**:
   - Every backup run and restore drill MUST emit an immutable audit log entry (timestamp, operator/service identity, SHA-256 digest, target bucket).
   - Restore access requires dual-admin approval and decrypts ONLY into an isolated recovery environment — never onto a developer workstation.
