-- ============================================================================
-- Migration: 20261208020000_security_audit_immutability_and_taxonomy.sql
-- Description: [SEC-09] Make public.security_audit_logs strictly append-only,
--              tamper-evident (SHA-256 hash chain + BEFORE UPDATE/DELETE/TRUNCATE
--              triggers + revoked DML privileges across PUBLIC, anon,
--              authenticated, and swift_app), restrict SELECT RLS strictly to
--              authenticated ADMIN users, and add canonical event taxonomy &
--              target_resource columns/indexes.
-- Jira Issue:  SIAA-145
-- Parent Epic: SIAA-136 (Zero-Exfiltration Defense-in-Depth)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Add Canonical Event Taxonomy, Target Resource & Tamper-Evident Hash Columns
-- ----------------------------------------------------------------------------
ALTER TABLE public.security_audit_logs
    ADD COLUMN IF NOT EXISTS event_type TEXT DEFAULT 'GENERAL',
    ADD COLUMN IF NOT EXISTS target_resource TEXT,
    ADD COLUMN IF NOT EXISTS prev_hash TEXT,
    ADD COLUMN IF NOT EXISTS entry_hash TEXT;

COMMENT ON COLUMN public.security_audit_logs.event_type IS
    'Canonical security event taxonomy: AUTH_FAILURE, BRUTE_FORCE_LOCKOUT, RBAC_DENIED, ADMIN_ELEVATION, ROLE_CHANGED, DATA_EXPORT_COMPLETED, DATA_EXPORT_DENIED, or GENERAL';
COMMENT ON COLUMN public.security_audit_logs.target_resource IS
    'Protected URI, export artifact, entity, or account targeted by the security event';
COMMENT ON COLUMN public.security_audit_logs.prev_hash IS
    'SHA-256 entry_hash of the immediately preceding audit record (or GENESIS for first chained row)';
COMMENT ON COLUMN public.security_audit_logs.entry_hash IS
    'Tamper-evident SHA-256 hex digest chaining prev_hash with immutable row attributes';

-- Performance indexes for anomaly queries and event taxonomy filtering
CREATE INDEX IF NOT EXISTS idx_security_audit_logs_event_type
    ON public.security_audit_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_security_audit_logs_severity_created_at
    ON public.security_audit_logs(severity, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Strict Append-Only Immutability Triggers (UPDATE, DELETE & TRUNCATE)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_security_audit_log_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'Audit ledger records in public.security_audit_logs are immutable and append-only. % is strictly forbidden.', TG_OP
        USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

DROP TRIGGER IF EXISTS trigger_prevent_security_audit_log_tampering ON public.security_audit_logs;
CREATE TRIGGER trigger_prevent_security_audit_log_tampering
    BEFORE UPDATE OR DELETE ON public.security_audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_security_audit_log_tampering();

DROP TRIGGER IF EXISTS trigger_prevent_security_audit_log_truncate ON public.security_audit_logs;
CREATE TRIGGER trigger_prevent_security_audit_log_truncate
    BEFORE TRUNCATE ON public.security_audit_logs
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_security_audit_log_tampering();

-- ----------------------------------------------------------------------------
-- 3. Tamper-Evident SHA-256 Hash Chain & Taxonomy Normalization Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.chain_security_audit_log_hash()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prev_hash TEXT;
    v_raw_event TEXT;
    v_normalized_event TEXT;
BEGIN
    -- Normalize canonical event_type from explicit column, metadata, or action
    v_raw_event := upper(trim(coalesce(
        nullif(NEW.event_type, ''),
        nullif(NEW.metadata ->> 'event_type', ''),
        nullif(NEW.metadata ->> 'eventType', ''),
        NEW.action,
        'GENERAL'
    )));

    IF v_raw_event IN (
        'AUTH_FAILURE',
        'BRUTE_FORCE_LOCKOUT',
        'RBAC_DENIED',
        'ADMIN_ELEVATION',
        'ROLE_CHANGED',
        'DATA_EXPORT_COMPLETED',
        'DATA_EXPORT_DENIED'
    ) THEN
        v_normalized_event := v_raw_event;
    ELSIF v_raw_event LIKE '%BRUTE_FORCE_LOCKOUT%' OR v_raw_event LIKE '%LOCKOUT%' THEN
        v_normalized_event := 'BRUTE_FORCE_LOCKOUT';
    ELSIF v_raw_event LIKE '%RBAC_DENIED%' OR v_raw_event LIKE '%FORBIDDEN%' THEN
        v_normalized_event := 'RBAC_DENIED';
    ELSIF v_raw_event LIKE '%DATA_EXPORT_DENIED%' OR v_raw_event LIKE '%EXPORT_DENIED%' THEN
        v_normalized_event := 'DATA_EXPORT_DENIED';
    ELSIF v_raw_event LIKE '%DATA_EXPORT_COMPLETED%' THEN
        v_normalized_event := 'DATA_EXPORT_COMPLETED';
    ELSIF v_raw_event LIKE '%ADMIN_ELEVATION%' OR v_raw_event LIKE '%ELEVATION%' THEN
        v_normalized_event := 'ADMIN_ELEVATION';
    ELSIF v_raw_event LIKE '%ROLE_CHANGED%' OR v_raw_event LIKE '%ROLE CHANGE%' THEN
        v_normalized_event := 'ROLE_CHANGED';
    ELSIF v_raw_event LIKE '%AUTH_FAILURE%' OR v_raw_event LIKE '%LOGIN FAIL%' THEN
        v_normalized_event := 'AUTH_FAILURE';
    ELSE
        v_normalized_event := 'GENERAL';
    END IF;

    NEW.event_type := v_normalized_event;

    -- Populate target_resource from explicit column or structured metadata
    IF NEW.target_resource IS NULL OR btrim(NEW.target_resource) = '' THEN
        NEW.target_resource := coalesce(
            nullif(NEW.metadata ->> 'target_resource', ''),
            nullif(NEW.metadata ->> 'targetResource', ''),
            nullif(NEW.metadata ->> 'uri', ''),
            nullif(NEW.metadata ->> 'endpoint', ''),
            nullif(NEW.metadata ->> 'export_type', ''),
            nullif(NEW.metadata ->> 'resource', '')
        );
    END IF;

    -- Chain onto the most recent entry_hash (or GENESIS)
    SELECT s.entry_hash
    INTO v_prev_hash
    FROM public.security_audit_logs s
    WHERE s.entry_hash IS NOT NULL
    ORDER BY s.created_at DESC, s.id DESC
    LIMIT 1;

    NEW.prev_hash := coalesce(v_prev_hash, 'GENESIS');
    NEW.entry_hash := encode(
        sha256(
            convert_to(
                concat_ws(
                    '|',
                    NEW.prev_hash,
                    coalesce(NEW.timestamp::text, ''),
                    coalesce(NEW.user_email, ''),
                    coalesce(NEW.event_type, ''),
                    coalesce(NEW.action, ''),
                    coalesce(NEW.severity, ''),
                    coalesce(NEW.terminal_ip, ''),
                    coalesce(NEW.target_resource, ''),
                    coalesce(NEW.metadata::text, '{}')
                ),
                'UTF8'
            )
        ),
        'hex'
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_chain_security_audit_log_hash ON public.security_audit_logs;
CREATE TRIGGER trigger_chain_security_audit_log_hash
    BEFORE INSERT ON public.security_audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.chain_security_audit_log_hash();

-- ----------------------------------------------------------------------------
-- 4. Revoke UPDATE, DELETE & TRUNCATE Privileges Across All Application Roles
-- ----------------------------------------------------------------------------
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.security_audit_logs FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'swift_app') THEN
        EXECUTE 'REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.security_audit_logs FROM swift_app';
        EXECUTE 'GRANT SELECT, INSERT ON TABLE public.security_audit_logs TO swift_app';
    END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 5. Restrict SELECT RLS Strictly to Authenticated ADMIN Users
-- ----------------------------------------------------------------------------
ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "security_audit_logs_select_policy" ON public.security_audit_logs;
DROP POLICY IF EXISTS "security_audit_logs_select_admin" ON public.security_audit_logs;

CREATE POLICY "security_audit_logs_select_admin"
    ON public.security_audit_logs
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));

-- ----------------------------------------------------------------------------
-- 6. Update Atomic RPC public.log_security_event (Backward-Compatible 4-Arg)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_security_event(
    p_action TEXT,
    p_severity TEXT DEFAULT 'info',
    p_terminal_ip TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_user_id UUID;
    v_email TEXT;
    v_new_id UUID;
    v_event_type TEXT;
    v_target_resource TEXT;
BEGIN
    IF p_severity NOT IN ('info', 'warning', 'security_alert') THEN
        RAISE EXCEPTION 'Invalid severity level: %. Allowed values are info, warning, security_alert.', p_severity
            USING ERRCODE = 'invalid_parameter_value';
    END IF;

    v_user_id := auth.uid();

    IF v_user_id IS NOT NULL THEN
        SELECT email INTO v_email FROM auth.users WHERE id = v_user_id;
        IF v_email IS NULL THEN
            v_email := coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'email', 'authenticated-user@swift.local');
        END IF;
    ELSE
        v_email := coalesce(p_metadata ->> 'user_email', p_metadata ->> 'userEmail', 'system@swift.local');
    END IF;

    v_event_type := coalesce(
        nullif(p_metadata ->> 'event_type', ''),
        nullif(p_metadata ->> 'eventType', ''),
        NULL
    );

    v_target_resource := coalesce(
        nullif(p_metadata ->> 'target_resource', ''),
        nullif(p_metadata ->> 'targetResource', ''),
        nullif(p_metadata ->> 'uri', ''),
        nullif(p_metadata ->> 'endpoint', ''),
        nullif(p_metadata ->> 'export_type', ''),
        nullif(p_metadata ->> 'resource', '')
    );

    INSERT INTO public.security_audit_logs (
        user_id,
        user_email,
        action,
        event_type,
        target_resource,
        severity,
        terminal_ip,
        metadata
    ) VALUES (
        v_user_id,
        v_email,
        p_action,
        v_event_type,
        v_target_resource,
        p_severity,
        p_terminal_ip,
        coalesce(p_metadata, '{}'::jsonb)
    ) RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.log_security_event(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_security_event(TEXT, TEXT, TEXT, JSONB) TO authenticated, service_role;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'swift_app') THEN
        EXECUTE 'GRANT EXECUTE ON FUNCTION public.log_security_event(TEXT, TEXT, TEXT, JSONB) TO swift_app';
    END IF;
END
$$;
