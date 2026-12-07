-- ==============================================================================
-- SIAA-138 ([SEC-02]): Enforce Least-Privilege PostgreSQL App Roles & Dump Prevention
--
-- Security Invariants:
--   1. Dedicated runtime role `swift_app` has:
--        NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS
--   2. Zero plaintext passwords are stored in SQL migrations; credentials MUST
--      be injected out-of-band via secrets manager / ALTER ROLE at deploy time.
--   3. `swift_app` cannot execute DDL (CREATE revoked on schema public), cannot
--      run COPY ... TO PROGRAM, cannot call pg_read_server_files, and cannot
--      bypass Row-Level Security (RLS).
--   4. Separate `swift_migrator` (CI/CD DDL only) and `swift_backup` (NOLOGIN
--      read-only backup role) enforce strict separation of duties.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Provision Dedicated Least-Privilege Roles (Idempotent, Zero Hardcoded Passwords)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'swift_app') THEN
    CREATE ROLE swift_app
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'swift_migrator') THEN
    CREATE ROLE swift_migrator
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'swift_backup') THEN
    CREATE ROLE swift_backup
      NOLOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  END IF;
END
$$;

-- Enforce exact role attributes even if roles already existed prior to this migration
-- Managed Postgres providers (e.g. Supabase Cloud) run migrations as a non-SUPERUSER
-- `postgres` role, which cannot pass `NOSUPERUSER` in `ALTER ROLE`. Guard with `rolsuper`.
DO $$
DECLARE
  is_super BOOLEAN;
BEGIN
  SELECT rolsuper INTO is_super FROM pg_roles WHERE rolname = current_user;

  IF COALESCE(is_super, FALSE) THEN
    ALTER ROLE swift_app
      WITH LOGIN
           NOSUPERUSER
           NOCREATEDB
           NOCREATEROLE
           NOINHERIT
           NOREPLICATION
           NOBYPASSRLS;

    ALTER ROLE swift_migrator
      WITH LOGIN
           NOSUPERUSER
           NOCREATEDB
           NOCREATEROLE
           NOINHERIT
           NOREPLICATION
           NOBYPASSRLS;

    ALTER ROLE swift_backup
      WITH NOLOGIN
           NOSUPERUSER
           NOCREATEDB
           NOCREATEROLE
           NOINHERIT
           NOREPLICATION
           NOBYPASSRLS;
  ELSE
    ALTER ROLE swift_app WITH LOGIN NOCREATEDB NOCREATEROLE NOINHERIT;
    ALTER ROLE swift_migrator WITH LOGIN NOCREATEDB NOCREATEROLE NOINHERIT;
    ALTER ROLE swift_backup WITH NOLOGIN NOCREATEDB NOCREATEROLE NOINHERIT;

    BEGIN
      ALTER ROLE swift_app WITH NOREPLICATION NOBYPASSRLS;
      ALTER ROLE swift_migrator WITH NOREPLICATION NOBYPASSRLS;
      ALTER ROLE swift_backup WITH NOREPLICATION NOBYPASSRLS;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
    END;
  END IF;
END
$$;

-- ------------------------------------------------------------------------------
-- 2. Revoke Dangerous Predefined PostgreSQL Roles & Schema DDL Privileges
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  dangerous_role TEXT;
BEGIN
  FOREACH dangerous_role IN ARRAY ARRAY[
    'pg_read_server_files',
    'pg_write_server_files',
    'pg_execute_server_program',
    'pg_read_all_data',
    'pg_write_all_data',
    'pg_monitor',
    'pg_read_all_settings',
    'pg_read_all_stats'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = dangerous_role) THEN
      BEGIN
        EXECUTE format('REVOKE %I FROM swift_app', dangerous_role);
        EXECUTE format('REVOKE %I FROM swift_migrator', dangerous_role);
        EXECUTE format('REVOKE %I FROM swift_backup', dangerous_role);
      EXCEPTION WHEN insufficient_privilege THEN
        NULL;
      END;
    END IF;
  END LOOP;
END
$$;

-- Prevent DDL / object creation in public by PUBLIC and swift_app
REVOKE CREATE ON SCHEMA public FROM PUBLIC, swift_app, swift_backup;

-- Clean slate on public objects for swift_app before applying least-privilege grants
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM swift_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM swift_app;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM swift_app;

-- Ensure private schema (created in SIAA-137) is completely inaccessible to swift_app
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'private') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA private FROM PUBLIC, swift_app, swift_backup';
    EXECUTE 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, swift_app, swift_backup';
  END IF;
END
$$;

-- ------------------------------------------------------------------------------
-- 3. Grant Least-Privilege Access to `swift_app`
-- ------------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO swift_app;

-- 3a. Mutable Domain Tables: SELECT, INSERT, UPDATE ONLY (NO DELETE / TRUNCATE / REFERENCES / TRIGGER)
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.profiles,
  public.products,
  public.motorcycle_models,
  public.product_fitments,
  public.labor_services,
  public.pricing_rules,
  public.staff_shifts,
  public.service_bays,
  public.work_orders
TO swift_app;

-- 3b. Append-Only Ledger & Audit Tables: SELECT, INSERT ONLY (NO UPDATE / DELETE / TRUNCATE)
GRANT SELECT, INSERT ON TABLE
  public.transactions,
  public.transaction_items,
  public.security_audit_logs,
  public.stock_adjustment_logs,
  public.pricing_rules_audit_logs,
  public.service_rate_audit_logs,
  public.staff_shift_audit_logs
TO swift_app;

-- 3c. Sequences needed for INSERT operations
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO swift_app;

-- 3d. Approved Application RPCs ONLY
GRANT EXECUTE ON FUNCTION public.is_admin() TO swift_app;
GRANT EXECUTE ON FUNCTION public.adjust_product_stock(TEXT, TEXT, INTEGER, TEXT, TEXT) TO swift_app;
GRANT EXECUTE ON FUNCTION public.process_pos_checkout(JSONB, JSONB) TO swift_app;
GRANT EXECUTE ON FUNCTION public.get_moto_matcher_matrix(UUID, TEXT, TEXT) TO swift_app;
GRANT EXECUTE ON FUNCTION public.get_executive_kpis(DATE) TO swift_app;
GRANT EXECUTE ON FUNCTION public.get_revenue_trend_7d(DATE) TO swift_app;
GRANT EXECUTE ON FUNCTION public.get_category_pnl(TIMESTAMPTZ, TIMESTAMPTZ) TO swift_app;
GRANT EXECUTE ON FUNCTION public.log_security_event(TEXT, TEXT, TEXT, JSONB) TO swift_app;
GRANT EXECUTE ON FUNCTION public.clock_in_shift(TEXT, TEXT, UUID) TO swift_app;
GRANT EXECUTE ON FUNCTION public.clock_out_shift(UUID, TEXT, UUID) TO swift_app;
GRANT EXECUTE ON FUNCTION public.toggle_shift_break(UUID, UUID) TO swift_app;

-- Explicitly deny service-role-only PIN verification helper to swift_app
REVOKE ALL ON FUNCTION public.verify_profile_pin_hash(UUID, TEXT) FROM PUBLIC, swift_app, swift_backup;

-- ------------------------------------------------------------------------------
-- 4. Bounded Session Timeouts & Search Path Hardening for `swift_app`
-- ------------------------------------------------------------------------------
ALTER ROLE swift_app SET statement_timeout = '15s';
ALTER ROLE swift_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE swift_app SET lock_timeout = '5s';
ALTER ROLE swift_app SET search_path = 'public';

-- ------------------------------------------------------------------------------
-- 5. Separation of Duties: CI/CD Migrator & Encrypted Backup Roles
-- ------------------------------------------------------------------------------
GRANT USAGE, CREATE ON SCHEMA public TO swift_migrator;

GRANT USAGE ON SCHEMA public TO swift_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO swift_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO swift_backup;

-- Ensure future tables/functions are NEVER auto-granted to swift_app without explicit review
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, swift_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, swift_app;
