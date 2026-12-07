# Requirements Quality Checklist: SIAA-138 (`[SEC-02]`)

## Completeness & Traceability
- [x] Every Jira acceptance criterion (Scenario 1 & Scenario 2) maps directly to testable SQL, runtime, and infrastructure controls.
- [x] All 16 `public` tables from `TABLE_RLS_MANIFEST` (SIAA-137) are explicitly classified as either mutable (`SELECT, INSERT, UPDATE`) or append-only (`SELECT, INSERT`).
- [x] Approved application RPCs from `RPC_SECURITY_MANIFEST` are explicitly granted `EXECUTE` to `swift_app`, excluding `verify_profile_pin_hash` (service-role only).
- [x] Dangerous built-in PostgreSQL roles (`pg_read_server_files`, `pg_write_server_files`, `pg_execute_server_program`, `pg_read_all_data`, `pg_write_all_data`) are explicitly revoked from `swift_app`.

## Clarity & Non-Ambiguity
- [x] Allowed production `sslmode` values (`require`, `verify-ca`, `verify-full`) and rejected values (`disable`, `allow`, `prefer`, omitted) are enumerated unambiguously.
- [x] Banned production superuser usernames (`postgres`, `supabase_admin`, `supabase_auth_admin`, `supabase_storage_admin`, `rdsadmin`, `root`) are explicitly enumerated.
- [x] Production network topology (`swift-edge` vs `swift-internal` with `internal: true`) is defined without ambiguity.

## Security & Operational Safety
- [x] Zero plaintext passwords appear in SQL migrations, Docker Compose files, `.env.example`, or test fixtures.
- [x] Validation errors never leak raw passwords or full database URLs containing credentials.
- [x] Local developer workflows (`SPRING_PROFILES_ACTIVE=local`, `NODE_ENV=development`/`test`) remain functional without breaking existing tests.
- [x] Encrypted, admin-only database backup procedures and ad-hoc `pg_dump` prohibitions are documented in `docs/security/database-backup-and-hardening-runbook.md`.

## Design Tokens & Accessibility (N/A Check)
- [x] Confirmed: SIAA-138 is a pure database, backend, and infrastructure security hardening ticket with zero UI component changes (no hardcoded colors or WCAG regressions introduced).
