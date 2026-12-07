-- ============================================================================
-- Migration: 20261208000000_revoke_anon_enforce_role_scoped_rls.sql
-- Description: [SEC-01] Revoke all anonymous (anon) & PUBLIC privileges across
--              the public schema, replace all permissive USING (true) policies
--              with strict role-scoped RLS policies, harden all SECURITY
--              DEFINER RPCs with explicit caller role/ownership verification,
--              and disable anonymous PostgREST OpenAPI schema introspection.
-- Jira Issue:  SIAA-137
-- Parent Epic: SIAA-136 (Zero-Exfiltration Defense-in-Depth)
-- ============================================================================

-- ============================================================================
-- SECTION 1: REVOKE ALL ANONYMOUS & PUBLIC PRIVILEGES IN SCHEMA public
-- ============================================================================

-- 1.1 Revoke all existing object privileges from PUBLIC and anon
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;

-- 1.2 Revoke schema usage from anon (blocks anonymous PostgREST access & OpenAPI introspection)
REVOKE USAGE ON SCHEMA public FROM anon;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon;

-- 1.3 Lock down default privileges for any future migrations
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon;

-- 1.4 Ensure authenticated & service_role retain explicit minimal schema & table grants
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Operational mutable tables
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.motorcycle_models TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_fitments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.labor_services TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.pricing_rules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.staff_shifts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.service_bays TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.work_orders TO authenticated;

-- Append-only ledger & transaction tables (no UPDATE/DELETE/TRUNCATE for authenticated)
GRANT SELECT, INSERT ON TABLE public.stock_adjustment_logs TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.stock_adjustment_logs FROM authenticated, anon, PUBLIC;

GRANT SELECT, INSERT ON TABLE public.pricing_rules_audit_logs TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.pricing_rules_audit_logs FROM authenticated, anon, PUBLIC;

GRANT SELECT, INSERT ON TABLE public.service_rate_audit_logs TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.service_rate_audit_logs FROM authenticated, anon, PUBLIC;

GRANT SELECT, INSERT ON TABLE public.security_audit_logs TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.security_audit_logs FROM authenticated, anon, PUBLIC;

GRANT SELECT, INSERT ON TABLE public.staff_shift_audit_logs TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.staff_shift_audit_logs FROM authenticated, anon, PUBLIC;

GRANT SELECT, INSERT ON TABLE public.transactions TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.transactions FROM authenticated, anon, PUBLIC;

GRANT SELECT, INSERT ON TABLE public.transaction_items TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.transaction_items FROM authenticated, anon, PUBLIC;

-- Service role full access for trusted server-side admin/kiosk actions
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;


-- ============================================================================
-- SECTION 2: NON-EXPOSED private SCHEMA RBAC HELPER FUNCTIONS
-- ============================================================================
-- Placing RBAC helpers in `private` (not exposed in PostgREST [api].schemas)
-- prevents direct RPC invocation, avoids RLS recursion on public.profiles,
-- and enables PostgreSQL InitPlan caching via `(SELECT private.has_any_role(...))`.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2.1 Trusted server-side service_role check
CREATE OR REPLACE FUNCTION private.is_service_role()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT current_setting('role', true) = 'service_role'
        OR COALESCE((SELECT auth.jwt() ->> 'role'), '') = 'service_role';
$$;

-- 2.2 Resolve active authenticated user's role from public.profiles
CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS public.user_role
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT p.role
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.status = 'Active'
    LIMIT 1;
$$;

-- 2.3 Verify caller is authenticated, active, and holds one of the allowed roles
CREATE OR REPLACE FUNCTION private.has_any_role(allowed_roles public.user_role[])
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.status = 'Active'
          AND p.role = ANY(allowed_roles)
    );
$$;

-- 2.4 Verify caller is active admin OR holds a specific granular permission flag
CREATE OR REPLACE FUNCTION private.has_permission(perm_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.status = 'Active'
          AND (
              p.role = 'admin'::public.user_role
              OR COALESCE((p.permissions ->> perm_key)::boolean, false) = true
          )
    );
$$;

REVOKE ALL ON FUNCTION private.is_service_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.has_any_role(public.user_role[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.has_permission(TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_service_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.has_any_role(public.user_role[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.has_permission(TEXT) TO authenticated, service_role;

-- Harden public.is_admin() to delegate consistently and block anon/PUBLIC execution
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT private.has_any_role(ARRAY['admin']::public.user_role[]);
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;


-- ============================================================================
-- SECTION 3: STRICT ROLE-SCOPED RLS POLICIES ACROSS ALL 16 PUBLIC TABLES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 3.1 public.profiles
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_admin" ON public.profiles;

CREATE POLICY "profiles_select_own"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_select_admin"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));

CREATE POLICY "profiles_insert_admin"
    ON public.profiles
    FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));

CREATE POLICY "profiles_update_admin"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])))
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));

CREATE POLICY "profiles_delete_admin"
    ON public.profiles
    FOR DELETE
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.2 public.products
-- ----------------------------------------------------------------------------
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on products" ON public.products;
DROP POLICY IF EXISTS "Allow admin full access on products" ON public.products;
DROP POLICY IF EXISTS "products_select_staff" ON public.products;
DROP POLICY IF EXISTS "products_insert_inventory" ON public.products;
DROP POLICY IF EXISTS "products_update_inventory" ON public.products;
DROP POLICY IF EXISTS "products_delete_admin" ON public.products;

CREATE POLICY "products_select_staff"
    ON public.products
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[])));

CREATE POLICY "products_insert_inventory"
    ON public.products
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[]))
        OR (SELECT private.has_permission('can_adjust_stock'))
    );

CREATE POLICY "products_update_inventory"
    ON public.products
    FOR UPDATE
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[]))
        OR (SELECT private.has_permission('can_adjust_stock'))
    )
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[]))
        OR (SELECT private.has_permission('can_adjust_stock'))
    );

CREATE POLICY "products_delete_admin"
    ON public.products
    FOR DELETE
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.3 public.motorcycle_models
-- ----------------------------------------------------------------------------
ALTER TABLE public.motorcycle_models ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access on motorcycle models" ON public.motorcycle_models;
DROP POLICY IF EXISTS "Admin full control on motorcycle models" ON public.motorcycle_models;
DROP POLICY IF EXISTS "motorcycle_models_select_staff" ON public.motorcycle_models;
DROP POLICY IF EXISTS "motorcycle_models_write_admin" ON public.motorcycle_models;

CREATE POLICY "motorcycle_models_select_staff"
    ON public.motorcycle_models
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[])));

CREATE POLICY "motorcycle_models_write_admin"
    ON public.motorcycle_models
    FOR ALL
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])))
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.4 public.product_fitments
-- ----------------------------------------------------------------------------
ALTER TABLE public.product_fitments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access on product fitments" ON public.product_fitments;
DROP POLICY IF EXISTS "Admin full control on fitments" ON public.product_fitments;
DROP POLICY IF EXISTS "product_fitments_select_staff" ON public.product_fitments;
DROP POLICY IF EXISTS "product_fitments_write_inventory" ON public.product_fitments;

CREATE POLICY "product_fitments_select_staff"
    ON public.product_fitments
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[])));

CREATE POLICY "product_fitments_write_inventory"
    ON public.product_fitments
    FOR ALL
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[])))
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.5 public.labor_services
-- ----------------------------------------------------------------------------
ALTER TABLE public.labor_services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on labor_services" ON public.labor_services;
DROP POLICY IF EXISTS "Allow admin full access on labor_services" ON public.labor_services;
DROP POLICY IF EXISTS "Allow service_role full access on labor_services" ON public.labor_services;
DROP POLICY IF EXISTS "labor_services_select_staff" ON public.labor_services;
DROP POLICY IF EXISTS "labor_services_write_admin" ON public.labor_services;

CREATE POLICY "labor_services_select_staff"
    ON public.labor_services
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[])));

CREATE POLICY "labor_services_write_admin"
    ON public.labor_services
    FOR ALL
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])))
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.6 public.pricing_rules
-- ----------------------------------------------------------------------------
ALTER TABLE public.pricing_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read on pricing_rules" ON public.pricing_rules;
DROP POLICY IF EXISTS "Allow authenticated read on pricing_rules" ON public.pricing_rules;
DROP POLICY IF EXISTS "Allow admin update on pricing_rules" ON public.pricing_rules;
DROP POLICY IF EXISTS "pricing_rules_select_authorized" ON public.pricing_rules;
DROP POLICY IF EXISTS "pricing_rules_update_authorized" ON public.pricing_rules;

CREATE POLICY "pricing_rules_select_authorized"
    ON public.pricing_rules
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'inventory_clerk']::public.user_role[]))
        OR (SELECT private.has_permission('can_manage_pricing'))
    );

CREATE POLICY "pricing_rules_update_authorized"
    ON public.pricing_rules
    FOR UPDATE
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (SELECT private.has_permission('can_manage_pricing'))
    )
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (SELECT private.has_permission('can_manage_pricing'))
    );


-- ----------------------------------------------------------------------------
-- 3.7 public.pricing_rules_audit_logs (ADMIN-ONLY)
-- ----------------------------------------------------------------------------
ALTER TABLE public.pricing_rules_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read on pricing_rules_audit_logs" ON public.pricing_rules_audit_logs;
DROP POLICY IF EXISTS "Allow admin insert on pricing_rules_audit_logs" ON public.pricing_rules_audit_logs;
DROP POLICY IF EXISTS "pricing_rules_audit_logs_select_admin" ON public.pricing_rules_audit_logs;
DROP POLICY IF EXISTS "pricing_rules_audit_logs_insert_admin" ON public.pricing_rules_audit_logs;

CREATE POLICY "pricing_rules_audit_logs_select_admin"
    ON public.pricing_rules_audit_logs
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));

CREATE POLICY "pricing_rules_audit_logs_insert_admin"
    ON public.pricing_rules_audit_logs
    FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.8 public.service_rate_audit_logs (ADMIN-ONLY)
-- ----------------------------------------------------------------------------
ALTER TABLE public.service_rate_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read on service_rate_audit_logs" ON public.service_rate_audit_logs;
DROP POLICY IF EXISTS "Allow admin insert on service_rate_audit_logs" ON public.service_rate_audit_logs;
DROP POLICY IF EXISTS "service_rate_audit_logs_select_admin" ON public.service_rate_audit_logs;
DROP POLICY IF EXISTS "service_rate_audit_logs_insert_admin" ON public.service_rate_audit_logs;

CREATE POLICY "service_rate_audit_logs_select_admin"
    ON public.service_rate_audit_logs
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));

CREATE POLICY "service_rate_audit_logs_insert_admin"
    ON public.service_rate_audit_logs
    FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.9 public.security_audit_logs (ADMIN-ONLY READ; SELF-ATTRIBUTED INSERT)
-- ----------------------------------------------------------------------------
ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "security_audit_logs_select_policy" ON public.security_audit_logs;
DROP POLICY IF EXISTS "security_audit_logs_insert_policy" ON public.security_audit_logs;
DROP POLICY IF EXISTS "security_audit_logs_select_admin" ON public.security_audit_logs;
DROP POLICY IF EXISTS "security_audit_logs_insert_self" ON public.security_audit_logs;

CREATE POLICY "security_audit_logs_select_admin"
    ON public.security_audit_logs
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));

CREATE POLICY "security_audit_logs_insert_self"
    ON public.security_audit_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT auth.uid()) IS NOT NULL
        AND user_id = (SELECT auth.uid())
        AND (SELECT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]))
    );


-- ----------------------------------------------------------------------------
-- 3.10 public.stock_adjustment_logs
-- ----------------------------------------------------------------------------
ALTER TABLE public.stock_adjustment_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read on stock_adjustment_logs" ON public.stock_adjustment_logs;
DROP POLICY IF EXISTS "Allow authenticated insert on stock_adjustment_logs" ON public.stock_adjustment_logs;
DROP POLICY IF EXISTS "Allow anon read on stock_adjustment_logs" ON public.stock_adjustment_logs;
DROP POLICY IF EXISTS "Allow anon insert on stock_adjustment_logs" ON public.stock_adjustment_logs;
DROP POLICY IF EXISTS "Allow service_role on stock_adjustment_logs" ON public.stock_adjustment_logs;
DROP POLICY IF EXISTS "stock_adjustment_logs_select_authorized" ON public.stock_adjustment_logs;
DROP POLICY IF EXISTS "stock_adjustment_logs_insert_authorized" ON public.stock_adjustment_logs;

CREATE POLICY "stock_adjustment_logs_select_authorized"
    ON public.stock_adjustment_logs
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[]))
        OR (SELECT private.has_permission('can_adjust_stock'))
        OR (SELECT private.has_permission('can_view_reports'))
    );

CREATE POLICY "stock_adjustment_logs_insert_authorized"
    ON public.stock_adjustment_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (
            (SELECT private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[]))
            OR (SELECT private.has_permission('can_adjust_stock'))
        )
        AND (user_id IS NULL OR user_id = (SELECT auth.uid()))
    );


-- ----------------------------------------------------------------------------
-- 3.11 public.transactions
-- ----------------------------------------------------------------------------
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read access on transactions" ON public.transactions;
DROP POLICY IF EXISTS "Allow insert access on transactions" ON public.transactions;
DROP POLICY IF EXISTS "transactions_select_scoped" ON public.transactions;
DROP POLICY IF EXISTS "transactions_insert_pos" ON public.transactions;

CREATE POLICY "transactions_select_scoped"
    ON public.transactions
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (SELECT private.has_permission('can_view_reports'))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND cashier_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "transactions_insert_pos"
    ON public.transactions
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND cashier_id = (SELECT auth.uid())
        )
    );


-- ----------------------------------------------------------------------------
-- 3.12 public.transaction_items
-- ----------------------------------------------------------------------------
ALTER TABLE public.transaction_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read access on transaction_items" ON public.transaction_items;
DROP POLICY IF EXISTS "Allow insert access on transaction_items" ON public.transaction_items;
DROP POLICY IF EXISTS "transaction_items_select_scoped" ON public.transaction_items;
DROP POLICY IF EXISTS "transaction_items_insert_pos" ON public.transaction_items;

CREATE POLICY "transaction_items_select_scoped"
    ON public.transaction_items
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (SELECT private.has_permission('can_view_reports'))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND EXISTS (
                SELECT 1
                FROM public.transactions t
                WHERE t.id = transaction_items.transaction_id
                  AND t.cashier_id = (SELECT auth.uid())
            )
        )
    );

CREATE POLICY "transaction_items_insert_pos"
    ON public.transaction_items
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND EXISTS (
                SELECT 1
                FROM public.transactions t
                WHERE t.id = transaction_items.transaction_id
                  AND t.cashier_id = (SELECT auth.uid())
            )
        )
    );


-- ----------------------------------------------------------------------------
-- 3.13 public.staff_shifts
-- ----------------------------------------------------------------------------
ALTER TABLE public.staff_shifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own shifts" ON public.staff_shifts;
DROP POLICY IF EXISTS "Users can insert own shifts" ON public.staff_shifts;
DROP POLICY IF EXISTS "Admins can view all shifts" ON public.staff_shifts;
DROP POLICY IF EXISTS "Admins can update all shifts" ON public.staff_shifts;
DROP POLICY IF EXISTS "staff_shifts_select_scoped" ON public.staff_shifts;
DROP POLICY IF EXISTS "staff_shifts_insert_scoped" ON public.staff_shifts;
DROP POLICY IF EXISTS "staff_shifts_update_scoped" ON public.staff_shifts;
DROP POLICY IF EXISTS "staff_shifts_delete_admin" ON public.staff_shifts;

CREATE POLICY "staff_shifts_select_scoped"
    ON public.staff_shifts
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            profile_id = (SELECT auth.uid())
            AND (SELECT private.has_any_role(ARRAY['staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]))
        )
    );

CREATE POLICY "staff_shifts_insert_scoped"
    ON public.staff_shifts
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            profile_id = (SELECT auth.uid())
            AND (SELECT private.has_any_role(ARRAY['staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]))
        )
    );

CREATE POLICY "staff_shifts_update_scoped"
    ON public.staff_shifts
    FOR UPDATE
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            profile_id = (SELECT auth.uid())
            AND (SELECT private.has_any_role(ARRAY['staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]))
        )
    )
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            profile_id = (SELECT auth.uid())
            AND (SELECT private.has_any_role(ARRAY['staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]))
        )
    );

CREATE POLICY "staff_shifts_delete_admin"
    ON public.staff_shifts
    FOR DELETE
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.14 public.staff_shift_audit_logs
-- ----------------------------------------------------------------------------
ALTER TABLE public.staff_shift_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own shift audit logs" ON public.staff_shift_audit_logs;
DROP POLICY IF EXISTS "Users can insert own shift audit logs" ON public.staff_shift_audit_logs;
DROP POLICY IF EXISTS "staff_shift_audit_logs_select_scoped" ON public.staff_shift_audit_logs;
DROP POLICY IF EXISTS "staff_shift_audit_logs_insert_scoped" ON public.staff_shift_audit_logs;

CREATE POLICY "staff_shift_audit_logs_select_scoped"
    ON public.staff_shift_audit_logs
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            profile_id = (SELECT auth.uid())
            AND (SELECT private.has_any_role(ARRAY['staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]))
        )
    );

CREATE POLICY "staff_shift_audit_logs_insert_scoped"
    ON public.staff_shift_audit_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            profile_id = (SELECT auth.uid())
            AND (SELECT private.has_any_role(ARRAY['staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]))
        )
    );


-- ----------------------------------------------------------------------------
-- 3.15 public.service_bays
-- ----------------------------------------------------------------------------
ALTER TABLE public.service_bays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_bays_select_all" ON public.service_bays;
DROP POLICY IF EXISTS "service_bays_admin_all" ON public.service_bays;
DROP POLICY IF EXISTS "service_bays_select_workshop" ON public.service_bays;
DROP POLICY IF EXISTS "service_bays_write_admin" ON public.service_bays;

CREATE POLICY "service_bays_select_workshop"
    ON public.service_bays
    FOR SELECT
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin', 'mechanic', 'cashier', 'staff']::public.user_role[])));

CREATE POLICY "service_bays_write_admin"
    ON public.service_bays
    FOR ALL
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])))
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ----------------------------------------------------------------------------
-- 3.16 public.work_orders
-- ----------------------------------------------------------------------------
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "work_orders_select_all" ON public.work_orders;
DROP POLICY IF EXISTS "work_orders_admin_all" ON public.work_orders;
DROP POLICY IF EXISTS "work_orders_mechanic_update_assigned" ON public.work_orders;
DROP POLICY IF EXISTS "work_orders_select_scoped" ON public.work_orders;
DROP POLICY IF EXISTS "work_orders_insert_pos" ON public.work_orders;
DROP POLICY IF EXISTS "work_orders_update_scoped" ON public.work_orders;
DROP POLICY IF EXISTS "work_orders_delete_admin" ON public.work_orders;

CREATE POLICY "work_orders_select_scoped"
    ON public.work_orders
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin', 'cashier', 'staff']::public.user_role[]))
        OR (
            (SELECT private.has_any_role(ARRAY['mechanic']::public.user_role[]))
            AND (mechanic_id = (SELECT auth.uid()) OR mechanic_id IS NULL)
        )
    );

CREATE POLICY "work_orders_insert_pos"
    ON public.work_orders
    FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT private.has_any_role(ARRAY['admin', 'cashier', 'staff']::public.user_role[])));

CREATE POLICY "work_orders_update_scoped"
    ON public.work_orders
    FOR UPDATE
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            (SELECT private.has_any_role(ARRAY['mechanic']::public.user_role[]))
            AND mechanic_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            (SELECT private.has_any_role(ARRAY['mechanic']::public.user_role[]))
            AND mechanic_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "work_orders_delete_admin"
    ON public.work_orders
    FOR DELETE
    TO authenticated
    USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));


-- ============================================================================
-- SECTION 4: HARDEN SECURITY DEFINER RPCs & DROP LEGACY OVERLOADS
-- ============================================================================

-- 4.0 Drop obsolete unguarded 2-arg/1-arg shift punch overloads from 20261017000000
DROP FUNCTION IF EXISTS public.clock_in_shift(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.clock_out_shift(UUID, TEXT);
DROP FUNCTION IF EXISTS public.toggle_shift_break(UUID);


-- 4.1 Hardened public.adjust_product_stock
CREATE OR REPLACE FUNCTION public.adjust_product_stock(
    p_sku TEXT,
    p_type TEXT,
    p_delta INTEGER,
    p_reason TEXT DEFAULT '',
    p_user_name TEXT DEFAULT 'Staff Member'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_user_id UUID;
    v_resolved_user_name TEXT;
    v_current_stock INTEGER;
    v_new_stock INTEGER;
    v_log_id UUID;
BEGIN
    -- Authorization guard: require service_role OR active admin/inventory_clerk/can_adjust_stock
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to adjust product stock.';
        END IF;

        IF NOT (
            private.has_any_role(ARRAY['admin', 'inventory_clerk']::public.user_role[])
            OR private.has_permission('can_adjust_stock')
        ) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Insufficient role or stock adjustment permission.';
        END IF;
    END IF;

    IF p_delta IS NULL OR p_delta = 0 THEN
        RAISE EXCEPTION 'ZERO_DELTA_NOT_ALLOWED'
            USING ERRCODE = 'P0002',
                  DETAIL = 'Adjustment quantity delta must be a non-zero integer.';
    END IF;

    v_user_id := auth.uid();

    IF v_user_id IS NOT NULL THEN
        SELECT COALESCE(full_name, email, 'Staff Member')
        INTO v_resolved_user_name
        FROM public.profiles
        WHERE id = v_user_id;

        IF v_resolved_user_name IS NULL THEN
            SELECT COALESCE(raw_user_meta_data->>'full_name', email, 'Staff Member')
            INTO v_resolved_user_name
            FROM auth.users
            WHERE id = v_user_id;
        END IF;
    ELSE
        v_resolved_user_name := COALESCE(p_user_name, 'Staff Member');
    END IF;

    SELECT stock INTO v_current_stock
    FROM public.products
    WHERE sku = p_sku
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PRODUCT_NOT_FOUND'
            USING ERRCODE = 'P0003',
                  DETAIL = format('Product with SKU %s does not exist in catalog.', p_sku);
    END IF;

    v_new_stock := v_current_stock + p_delta;
    IF v_new_stock < 0 THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK'
            USING ERRCODE = 'P0001',
                  DETAIL = format('Insufficient stock for SKU %s. Current: %s, Requested Delta: %s.', p_sku, v_current_stock, p_delta);
    END IF;

    UPDATE public.products
    SET stock = v_new_stock,
        updated_at = timezone('utc'::text, now())
    WHERE sku = p_sku;

    INSERT INTO public.stock_adjustment_logs (
        sku,
        adjustment_type,
        quantity_delta,
        previous_stock,
        new_stock,
        reason,
        user_id,
        user_name,
        created_at
    ) VALUES (
        p_sku,
        COALESCE(p_type, 'Stock Adjustment'),
        p_delta,
        v_current_stock,
        v_new_stock,
        COALESCE(p_reason, ''),
        v_user_id,
        COALESCE(v_resolved_user_name, 'Staff Member'),
        timezone('utc'::text, now())
    )
    RETURNING id INTO v_log_id;

    RETURN jsonb_build_object(
        'success', true,
        'sku', p_sku,
        'previous_stock', v_current_stock,
        'new_stock', v_new_stock,
        'quantity_delta', p_delta,
        'adjustment_type', p_type,
        'log_id', v_log_id,
        'user_name', v_resolved_user_name
    );
END;
$$;


-- 4.2 Hardened public.process_pos_checkout
CREATE OR REPLACE FUNCTION public.process_pos_checkout(
    p_transaction JSONB,
    p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_receipt_number TEXT;
    v_cashier_id UUID;
    v_cashier_name TEXT;
    v_resolved_name TEXT;
    v_pricing_mode TEXT;
    v_subtotal NUMERIC(10, 2);
    v_discount_type TEXT;
    v_discount_rate NUMERIC(5, 4);
    v_discount_amount NUMERIC(10, 2);
    v_total_due NUMERIC(10, 2);
    v_cash_tendered NUMERIC(10, 2);
    v_change_due NUMERIC(10, 2);
    v_payment_method TEXT;
    v_vatable_sales NUMERIC(10, 2);
    v_vat_amount NUMERIC(10, 2);
    v_tax_exempt_sales NUMERIC(10, 2);
    v_transaction_id UUID;
    r_item RECORD;
    v_current_stock INT;
    v_new_stock INT;
    v_items_count INT := 0;
    v_parts_decremented INT := 0;
BEGIN
    -- Authorization guard: require service_role OR active admin/cashier/staff
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to process POS checkout.';
        END IF;

        IF NOT private.has_any_role(ARRAY['admin', 'cashier', 'staff']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Only active admin, cashier, or staff accounts may process POS checkout.';
        END IF;
    END IF;

    IF p_transaction IS NULL OR jsonb_typeof(p_transaction) != 'object' THEN
        RAISE EXCEPTION 'INVALID_TRANSACTION_PAYLOAD'
            USING ERRCODE = 'P0002',
                  DETAIL = 'Transaction payload must be a non-null JSON object.';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) != 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'EMPTY_ITEMS_PAYLOAD'
            USING ERRCODE = 'P0003',
                  DETAIL = 'Items payload must be a non-empty JSON array.';
    END IF;

    v_receipt_number := NULLIF(trim(p_transaction->>'receipt_number'), '');
    IF v_receipt_number IS NULL THEN
        v_receipt_number := 'TX-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(floor(random() * 10000)::text, 4, '0');
    END IF;

    -- Non-repudiation: authenticated non-service callers cannot spoof cashier_id
    IF private.is_service_role() THEN
        v_cashier_id := auth.uid();
        IF v_cashier_id IS NULL AND p_transaction->>'cashier_id' IS NOT NULL THEN
            BEGIN
                v_cashier_id := (p_transaction->>'cashier_id')::uuid;
            EXCEPTION WHEN OTHERS THEN
                v_cashier_id := NULL;
            END;
        END IF;
    ELSE
        v_cashier_id := auth.uid();
    END IF;

    v_cashier_name := COALESCE(NULLIF(trim(p_transaction->>'cashier_name'), ''), 'Cashier');
    IF v_cashier_id IS NOT NULL THEN
        SELECT COALESCE(full_name, email, v_cashier_name)
        INTO v_resolved_name
        FROM public.profiles
        WHERE id = v_cashier_id;

        IF v_resolved_name IS NOT NULL THEN
            v_cashier_name := v_resolved_name;
        END IF;
    END IF;

    v_pricing_mode := COALESCE(p_transaction->>'pricing_mode', 'retail');
    v_subtotal := COALESCE((p_transaction->>'subtotal')::numeric, 0.00);
    v_discount_type := NULLIF(trim(p_transaction->>'discount_type'), '');
    v_discount_rate := COALESCE((p_transaction->>'discount_rate')::numeric, 0.0000);
    v_discount_amount := COALESCE((p_transaction->>'discount_amount')::numeric, 0.00);
    v_total_due := COALESCE((p_transaction->>'total_due')::numeric, 0.00);
    v_cash_tendered := COALESCE((p_transaction->>'cash_tendered')::numeric, v_total_due);
    v_change_due := COALESCE((p_transaction->>'change_due')::numeric, 0.00);
    v_payment_method := COALESCE(NULLIF(trim(p_transaction->>'payment_method'), ''), 'Cash');

    v_vatable_sales := COALESCE(
        (p_transaction->>'vatable_sales')::numeric,
        (p_transaction->>'vatableSales')::numeric,
        NULL
    );
    v_vat_amount := COALESCE(
        (p_transaction->>'vat_amount')::numeric,
        (p_transaction->>'vatAmount')::numeric,
        NULL
    );
    v_tax_exempt_sales := COALESCE(
        (p_transaction->>'tax_exempt_sales')::numeric,
        (p_transaction->>'taxExemptSales')::numeric,
        NULL
    );

    IF v_vatable_sales IS NULL OR v_vat_amount IS NULL OR v_tax_exempt_sales IS NULL THEN
        IF v_discount_type IN ('senior', 'pwd', 'senior_pwd') THEN
            v_vatable_sales := 0.00;
            v_vat_amount := 0.00;
            v_tax_exempt_sales := v_total_due;
        ELSE
            v_vatable_sales := round(v_total_due / 1.12, 2);
            v_vat_amount := round(v_total_due - v_vatable_sales, 2);
            v_tax_exempt_sales := 0.00;
        END IF;
    END IF;

    INSERT INTO public.transactions (
        receipt_number,
        cashier_id,
        cashier_name,
        pricing_mode,
        subtotal,
        discount_type,
        discount_rate,
        discount_amount,
        total_due,
        cash_tendered,
        change_due,
        payment_method,
        vatable_sales,
        vat_amount,
        tax_exempt_sales,
        created_at
    ) VALUES (
        v_receipt_number,
        v_cashier_id,
        v_cashier_name,
        v_pricing_mode,
        v_subtotal,
        v_discount_type,
        v_discount_rate,
        v_discount_amount,
        v_total_due,
        v_cash_tendered,
        v_change_due,
        v_payment_method,
        v_vatable_sales,
        v_vat_amount,
        v_tax_exempt_sales,
        timezone('utc'::text, now())
    ) RETURNING id INTO v_transaction_id;

    FOR r_item IN
        SELECT * FROM jsonb_to_recordset(p_items) AS x(
            item_type TEXT,
            item_sku_or_code TEXT,
            item_name TEXT,
            unit_price NUMERIC,
            quantity INT,
            subtotal NUMERIC,
            bay TEXT,
            shelf_location TEXT
        )
        ORDER BY item_sku_or_code ASC
    LOOP
        INSERT INTO public.transaction_items (
            transaction_id,
            item_type,
            item_sku_or_code,
            item_name,
            unit_price,
            quantity,
            subtotal,
            bay,
            shelf_location
        ) VALUES (
            v_transaction_id,
            r_item.item_type,
            r_item.item_sku_or_code,
            r_item.item_name,
            r_item.unit_price,
            r_item.quantity,
            r_item.subtotal,
            r_item.bay,
            r_item.shelf_location
        );

        IF r_item.item_type = 'part' THEN
            SELECT stock INTO v_current_stock
            FROM public.products
            WHERE sku = r_item.item_sku_or_code
            FOR UPDATE;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'PRODUCT_NOT_FOUND: %', r_item.item_sku_or_code
                    USING ERRCODE = 'P0003',
                          DETAIL = format('Product with SKU %s not found in catalog.', r_item.item_sku_or_code);
            END IF;

            v_new_stock := v_current_stock - r_item.quantity;
            IF v_new_stock < 0 THEN
                RAISE EXCEPTION 'INSUFFICIENT_STOCK: %', r_item.item_sku_or_code
                    USING ERRCODE = 'P0001',
                          DETAIL = format('Insufficient stock for SKU %s. Current: %s, Requested: %s.', r_item.item_sku_or_code, v_current_stock, r_item.quantity);
            END IF;

            UPDATE public.products
            SET stock = v_new_stock,
                updated_at = timezone('utc'::text, now())
            WHERE sku = r_item.item_sku_or_code;

            INSERT INTO public.stock_adjustment_logs (
                sku,
                adjustment_type,
                quantity_delta,
                previous_stock,
                new_stock,
                reason,
                user_id,
                user_name,
                created_at
            ) VALUES (
                r_item.item_sku_or_code,
                'POS Sale',
                -r_item.quantity,
                v_current_stock,
                v_new_stock,
                'POS Sale Receipt: ' || v_receipt_number,
                v_cashier_id,
                v_cashier_name,
                timezone('utc'::text, now())
            );

            v_parts_decremented := v_parts_decremented + 1;
        END IF;

        v_items_count := v_items_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'success', true,
        'transaction_id', v_transaction_id,
        'receipt_number', v_receipt_number,
        'items_count', v_items_count,
        'parts_decremented', v_parts_decremented,
        'created_at', timezone('utc'::text, now())
    );
END;
$$;


-- 4.3 Hardened public.get_moto_matcher_matrix
CREATE OR REPLACE FUNCTION public.get_moto_matcher_matrix(
    p_model_id UUID,
    p_category TEXT DEFAULT NULL,
    p_search TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_clean_search TEXT := NULL;
    v_clean_category TEXT := NULL;
    v_result JSONB;
BEGIN
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to query MotoMatcher compatibility matrix.';
        END IF;

        IF NOT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Active staff profile required to query MotoMatcher compatibility matrix.';
        END IF;
    END IF;

    IF p_model_id IS NULL THEN
        RETURN jsonb_build_object(
            'oem_parts', '[]'::jsonb,
            'aftermarket_parts', '[]'::jsonb
        );
    END IF;

    IF p_search IS NOT NULL AND btrim(p_search) <> '' THEN
        v_clean_search := btrim(p_search);
    END IF;

    IF p_category IS NOT NULL AND btrim(p_category) <> '' THEN
        v_clean_category := btrim(p_category);
    END IF;

    WITH candidate_parts AS (
        SELECT
            p.id,
            p.sku,
            p.name,
            p.brand,
            p.category,
            p.retail AS retail_price,
            p.stock AS stock_level,
            p.min_threshold,
            p.location AS shelf_location,
            pf.fitment_type,
            pf.notes AS fitment_notes,
            pf.year_range,
            false AS is_universal
        FROM public.product_fitments pf
        JOIN public.products p ON p.id = pf.product_id
        WHERE pf.model_id = p_model_id
          AND (v_clean_category IS NULL OR LOWER(p.category) = LOWER(v_clean_category))
          AND (
              v_clean_search IS NULL
              OR p.sku ILIKE '%' || v_clean_search || '%'
              OR p.name ILIKE '%' || v_clean_search || '%'
              OR p.brand ILIKE '%' || v_clean_search || '%'
              OR COALESCE(pf.notes, '') ILIKE '%' || v_clean_search || '%'
          )

        UNION ALL

        SELECT
            p.id,
            p.sku,
            p.name,
            p.brand,
            p.category,
            p.retail AS retail_price,
            p.stock AS stock_level,
            p.min_threshold,
            p.location AS shelf_location,
            'universal' AS fitment_type,
            COALESCE(pf.notes, p.description) AS fitment_notes,
            pf.year_range,
            true AS is_universal
        FROM public.products p
        LEFT JOIN public.product_fitments pf ON pf.product_id = p.id
        LEFT JOIN public.motorcycle_models mm ON mm.id = pf.model_id
        WHERE (p.model = 'Universal' OR mm.make = 'Universal' OR pf.fitment_type = 'universal')
          AND (v_clean_category IS NULL OR LOWER(p.category) = LOWER(v_clean_category))
          AND (
              v_clean_search IS NULL
              OR p.sku ILIKE '%' || v_clean_search || '%'
              OR p.name ILIKE '%' || v_clean_search || '%'
              OR p.brand ILIKE '%' || v_clean_search || '%'
              OR COALESCE(pf.notes, '') ILIKE '%' || v_clean_search || '%'
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.product_fitments sub_pf
              WHERE sub_pf.product_id = p.id
                AND sub_pf.model_id = p_model_id
          )
    ),
    deduped_candidates AS (
        SELECT DISTINCT ON (cp.id)
            cp.id,
            cp.sku,
            cp.name,
            cp.brand,
            cp.category,
            cp.retail_price,
            cp.stock_level,
            cp.min_threshold,
            cp.shelf_location,
            cp.fitment_type,
            cp.fitment_notes,
            cp.year_range,
            cp.is_universal
        FROM candidate_parts cp
        ORDER BY cp.id, cp.is_universal ASC
    ),
    oem_benchmarks AS (
        SELECT DISTINCT ON (category)
            sku AS oem_sku,
            category,
            retail_price AS oem_retail
        FROM deduped_candidates
        WHERE fitment_type = 'oem' AND retail_price > 0
        ORDER BY category, retail_price ASC
    ),
    oem_dataset AS (
        SELECT
            jsonb_build_object(
                'id', d.id,
                'sku', d.sku,
                'name', d.name,
                'brand', d.brand,
                'category', d.category,
                'retail_price', d.retail_price,
                'stock_level', d.stock_level,
                'min_threshold', d.min_threshold,
                'shelf_location', d.shelf_location,
                'fitment_type', 'oem',
                'fitment_notes', d.fitment_notes,
                'year_range', d.year_range,
                'is_universal', false,
                'upsell_delta_amount', null,
                'upsell_delta_percent', null,
                'upsell_badge', null,
                'oem_reference_sku', null
            ) AS part_json
        FROM deduped_candidates d
        WHERE d.fitment_type = 'oem'
        ORDER BY d.category ASC, d.name ASC
    ),
    aftermarket_dataset AS (
        SELECT
            jsonb_build_object(
                'id', d.id,
                'sku', d.sku,
                'name', d.name,
                'brand', d.brand,
                'category', d.category,
                'retail_price', d.retail_price,
                'stock_level', d.stock_level,
                'min_threshold', d.min_threshold,
                'shelf_location', d.shelf_location,
                'fitment_type', d.fitment_type,
                'fitment_notes', d.fitment_notes,
                'year_range', d.year_range,
                'is_universal', d.is_universal,
                'upsell_delta_amount',
                    CASE
                        WHEN ob.oem_retail IS NOT NULL THEN ROUND(d.retail_price - ob.oem_retail, 2)
                        ELSE NULL
                    END,
                'upsell_delta_percent',
                    CASE
                        WHEN ob.oem_retail IS NOT NULL AND ob.oem_retail > 0
                        THEN ROUND(((d.retail_price - ob.oem_retail) / ob.oem_retail) * 100.0, 1)
                        ELSE NULL
                    END,
                'upsell_badge',
                    CASE
                        WHEN ob.oem_retail IS NOT NULL AND ob.oem_retail > 0 THEN
                            CASE
                                WHEN (d.retail_price - ob.oem_retail) >= 0 THEN
                                    '+₱' || TO_CHAR(d.retail_price - ob.oem_retail, 'FM999,999,990.00') ||
                                    ' (+' || TO_CHAR(ROUND(((d.retail_price - ob.oem_retail) / ob.oem_retail) * 100.0, 1), 'FM990.0') || '%)'
                                ELSE
                                    '-₱' || TO_CHAR(ABS(d.retail_price - ob.oem_retail), 'FM999,999,990.00') ||
                                    ' (-' || TO_CHAR(ABS(ROUND(((d.retail_price - ob.oem_retail) / ob.oem_retail) * 100.0, 1)), 'FM990.0') || '%)'
                            END
                        ELSE NULL
                    END,
                'oem_reference_sku', ob.oem_sku
            ) AS part_json
        FROM deduped_candidates d
        LEFT JOIN oem_benchmarks ob ON ob.category = d.category
        WHERE d.fitment_type IN ('aftermarket', 'universal')
        ORDER BY d.is_universal ASC, d.category ASC, d.name ASC
    )
    SELECT jsonb_build_object(
        'oem_parts', COALESCE((SELECT jsonb_agg(part_json) FROM oem_dataset), '[]'::jsonb),
        'aftermarket_parts', COALESCE((SELECT jsonb_agg(part_json) FROM aftermarket_dataset), '[]'::jsonb)
    ) INTO v_result;

    RETURN v_result;
END;
$$;


-- 4.4 Hardened Executive Analytics RPCs (ADMIN OR can_view_reports ONLY)
CREATE OR REPLACE FUNCTION public.get_executive_kpis(
    p_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_today_start TIMESTAMPTZ := p_date::timestamptz;
    v_today_end TIMESTAMPTZ := (p_date + interval '1 day')::timestamptz;
    v_yesterday_start TIMESTAMPTZ := (p_date - interval '1 day')::timestamptz;
    v_yesterday_end TIMESTAMPTZ := p_date::timestamptz;
    v_mtd_start TIMESTAMPTZ := date_trunc('month', p_date::timestamptz);

    v_revenue_today NUMERIC(14, 2) := 0.00;
    v_revenue_yesterday NUMERIC(14, 2) := 0.00;
    v_revenue_growth_pct NUMERIC(12, 2) := 0.00;

    v_active_work_orders INT := 0;
    v_pending_parts INT := 0;

    v_mtd_revenue NUMERIC(14, 2) := 0.00;
    v_mtd_cogs NUMERIC(14, 2) := 0.00;
    v_gross_profit NUMERIC(14, 2) := 0.00;
    v_net_margin_pct NUMERIC(12, 2) := 0.00;

    v_low_stock_count INT := 0;
BEGIN
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to access executive KPIs.';
        END IF;

        IF NOT (
            private.has_any_role(ARRAY['admin']::public.user_role[])
            OR private.has_permission('can_view_reports')
        ) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Admin role or can_view_reports permission required to access executive KPIs.';
        END IF;
    END IF;

    SELECT
        COALESCE(SUM(CASE WHEN created_at >= v_today_start AND created_at < v_today_end THEN total_due ELSE 0 END), 0.00),
        COALESCE(SUM(CASE WHEN created_at >= v_yesterday_start AND created_at < v_yesterday_end THEN total_due ELSE 0 END), 0.00)
    INTO v_revenue_today, v_revenue_yesterday
    FROM public.transactions
    WHERE created_at >= v_yesterday_start AND created_at < v_today_end;

    IF v_revenue_yesterday > 0 THEN
        v_revenue_growth_pct := ROUND(((v_revenue_today - v_revenue_yesterday) / v_revenue_yesterday) * 100.0, 2);
    ELSIF v_revenue_today > 0 THEN
        v_revenue_growth_pct := 100.00;
    ELSE
        v_revenue_growth_pct := 0.00;
    END IF;

    SELECT
        COALESCE(COUNT(*) FILTER (WHERE status = 'IN PROGRESS'), 0),
        COALESCE(COUNT(*) FILTER (WHERE status = 'PENDING_PARTS'), 0)
    INTO v_active_work_orders, v_pending_parts
    FROM public.work_orders;

    SELECT
        COALESCE(SUM(t.total_due), 0.00)
    INTO v_mtd_revenue
    FROM public.transactions t
    WHERE t.created_at >= v_mtd_start AND t.created_at < v_today_end;

    SELECT
        COALESCE(SUM(ti.quantity * COALESCE(p.cost, 0.00)), 0.00)
    INTO v_mtd_cogs
    FROM public.transaction_items ti
    JOIN public.transactions t ON t.id = ti.transaction_id
    LEFT JOIN public.products p ON p.sku = ti.item_sku_or_code
    WHERE t.created_at >= v_mtd_start
      AND t.created_at < v_today_end
      AND ti.item_type = 'part';

    v_gross_profit := ROUND(v_mtd_revenue - v_mtd_cogs, 2);

    IF v_mtd_revenue > 0 THEN
        v_net_margin_pct := ROUND(((v_mtd_revenue - v_mtd_cogs) / v_mtd_revenue) * 100.0, 2);
    ELSE
        v_net_margin_pct := 0.00;
    END IF;

    SELECT
        COALESCE(COUNT(*), 0)
    INTO v_low_stock_count
    FROM public.products
    WHERE stock <= min_threshold;

    RETURN jsonb_build_object(
        'gross_revenue_today', v_revenue_today,
        'gross_revenue_yesterday', v_revenue_yesterday,
        'revenue_growth_pct', v_revenue_growth_pct,
        'active_work_orders_count', v_active_work_orders,
        'pending_parts_count', v_pending_parts,
        'net_profit_margin_pct', v_net_margin_pct,
        'gross_profit_amount', v_gross_profit,
        'critical_low_stock_count', v_low_stock_count
    );
END;
$$;


CREATE OR REPLACE FUNCTION public.get_revenue_trend_7d(
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    date DATE,
    day_label TEXT,
    parts_amount NUMERIC(10, 2),
    labor_amount NUMERIC(10, 2),
    total_amount NUMERIC(10, 2),
    parts_height_percent NUMERIC(5, 2),
    labor_height_percent NUMERIC(5, 2)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_start_date DATE := p_end_date - 6;
BEGIN
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to access revenue trends.';
        END IF;

        IF NOT (
            private.has_any_role(ARRAY['admin']::public.user_role[])
            OR private.has_permission('can_view_reports')
        ) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Admin role or can_view_reports permission required to access revenue trends.';
        END IF;
    END IF;

    RETURN QUERY
    WITH calendar AS (
        SELECT series_date::DATE AS day_date
        FROM generate_series(v_start_date::timestamp, p_end_date::timestamp, interval '1 day') AS series_date
    ),
    daily_sales AS (
        SELECT
            c.day_date,
            to_char(c.day_date, 'Dy') AS day_txt,
            COALESCE(SUM(CASE WHEN ti.item_type = 'part' THEN ti.subtotal ELSE 0 END), 0.00) AS parts_rev,
            COALESCE(SUM(CASE WHEN ti.item_type = 'service' THEN ti.subtotal ELSE 0 END), 0.00) AS labor_rev
        FROM calendar c
        LEFT JOIN public.transactions t
            ON t.created_at >= c.day_date::timestamptz
           AND t.created_at < (c.day_date + 1)::timestamptz
        LEFT JOIN public.transaction_items ti
            ON ti.transaction_id = t.id
        GROUP BY c.day_date
    ),
    totals AS (
        SELECT
            ds.day_date,
            ds.day_txt,
            ds.parts_rev,
            ds.labor_rev,
            (ds.parts_rev + ds.labor_rev) AS day_total,
            MAX(ds.parts_rev + ds.labor_rev) OVER () AS max_total
        FROM daily_sales ds
    )
    SELECT
        t.day_date AS date,
        t.day_txt AS day_label,
        ROUND(t.parts_rev, 2) AS parts_amount,
        ROUND(t.labor_rev, 2) AS labor_amount,
        ROUND(t.day_total, 2) AS total_amount,
        CASE
            WHEN t.max_total > 0 THEN ROUND((t.parts_rev / t.max_total) * 100.0, 2)
            ELSE 0.00
        END AS parts_height_percent,
        CASE
            WHEN t.max_total > 0 THEN ROUND((t.labor_rev / t.max_total) * 100.0, 2)
            ELSE 0.00
        END AS labor_height_percent
    FROM totals t
    ORDER BY t.day_date ASC;
END;
$$;


CREATE OR REPLACE FUNCTION public.get_category_pnl(
    p_start_date TIMESTAMPTZ,
    p_end_date TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_categories JSONB;
    v_summary JSONB;
BEGIN
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to access category P&L reports.';
        END IF;

        IF NOT (
            private.has_any_role(ARRAY['admin']::public.user_role[])
            OR private.has_permission('can_view_reports')
        ) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Admin role or can_view_reports permission required to access category P&L reports.';
        END IF;
    END IF;

    WITH base_categories AS (
        SELECT unnest(ARRAY[
            'Fluids',
            'Drivetrain',
            'Brakes',
            'Ignition',
            'Engine',
            'Tires',
            'Accessories',
            'Workshop Labor'
        ]) AS cat_name
    ),
    period_items AS (
        SELECT
            CASE
                WHEN ti.item_type = 'service' THEN 'Workshop Labor'
                ELSE COALESCE(p.category, 'Accessories')
            END AS category_name,
            ti.quantity,
            ti.subtotal AS item_revenue,
            CASE
                WHEN ti.item_type = 'service' THEN 0.00
                ELSE (ti.quantity * COALESCE(p.cost, 0.00))
            END AS item_cost
        FROM public.transaction_items ti
        JOIN public.transactions t ON t.id = ti.transaction_id
        LEFT JOIN public.products p ON p.sku = ti.item_sku_or_code
        WHERE t.created_at >= p_start_date AND t.created_at <= p_end_date
    ),
    aggregated AS (
        SELECT
            bc.cat_name AS category,
            COALESCE(SUM(pi.quantity), 0)::INT AS units_sold,
            COALESCE(ROUND(SUM(pi.item_revenue), 2), 0.00) AS gross_revenue,
            COALESCE(ROUND(SUM(pi.item_cost), 2), 0.00) AS cogs,
            COALESCE(ROUND(SUM(pi.item_revenue) - SUM(pi.item_cost), 2), 0.00) AS net_profit,
            CASE
                WHEN SUM(pi.item_revenue) > 0 THEN
                    ROUND(((SUM(pi.item_revenue) - SUM(pi.item_cost)) / SUM(pi.item_revenue)) * 100.0, 2)
                ELSE 0.00
            END AS margin_pct
        FROM base_categories bc
        LEFT JOIN period_items pi ON pi.category_name = bc.cat_name
        GROUP BY bc.cat_name
        ORDER BY gross_revenue DESC, bc.cat_name ASC
    ),
    summary_calc AS (
        SELECT
            COALESCE(SUM(units_sold), 0)::INT AS total_units_sold,
            COALESCE(SUM(gross_revenue), 0.00) AS total_gross_revenue,
            COALESCE(SUM(cogs), 0.00) AS total_cogs,
            COALESCE(SUM(net_profit), 0.00) AS total_net_profit,
            CASE
                WHEN SUM(gross_revenue) > 0 THEN
                    ROUND(((SUM(gross_revenue) - SUM(cogs)) / SUM(gross_revenue)) * 100.0, 2)
                ELSE 0.00
            END AS overall_margin_pct
        FROM aggregated
    )
    SELECT
        jsonb_agg(
            jsonb_build_object(
                'category', a.category,
                'units_sold', a.units_sold,
                'gross_revenue', a.gross_revenue,
                'cogs', a.cogs,
                'net_profit', a.net_profit,
                'margin_pct', a.margin_pct
            )
        ),
        jsonb_build_object(
            'total_units_sold', s.total_units_sold,
            'total_gross_revenue', s.total_gross_revenue,
            'total_cogs', s.total_cogs,
            'total_net_profit', s.total_net_profit,
            'overall_margin_pct', s.overall_margin_pct
        )
    INTO v_categories, v_summary
    FROM aggregated a, summary_calc s
    GROUP BY s.total_units_sold, s.total_gross_revenue, s.total_cogs, s.total_net_profit, s.overall_margin_pct;

    RETURN jsonb_build_object(
        'categories', COALESCE(v_categories, '[]'::jsonb),
        'summary', COALESCE(v_summary, jsonb_build_object(
            'total_units_sold', 0,
            'total_gross_revenue', 0.00,
            'total_cogs', 0.00,
            'total_net_profit', 0.00,
            'overall_margin_pct', 0.00
        ))
    );
END;
$$;


-- 4.5 Hardened public.log_security_event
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
BEGIN
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to record security audit events.';
        END IF;

        IF NOT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Active staff profile required to record security audit events.';
        END IF;
    END IF;

    IF p_severity NOT IN ('info', 'warning', 'security_alert') THEN
        RAISE EXCEPTION 'Invalid severity level: %. Allowed values are info, warning, security_alert.', p_severity
            USING ERRCODE = 'invalid_parameter_value';
    END IF;

    v_user_id := auth.uid();

    IF v_user_id IS NOT NULL THEN
        SELECT email INTO v_email FROM auth.users WHERE id = v_user_id;
        IF v_email IS NULL THEN
            v_email := COALESCE(current_setting('request.jwt.claims', true)::jsonb->>'email', 'authenticated-user@swift.local');
        END IF;
    ELSE
        v_email := COALESCE(p_metadata->>'user_email', 'system@swift.local');
    END IF;

    INSERT INTO public.security_audit_logs (
        user_id,
        user_email,
        action,
        severity,
        terminal_ip,
        metadata
    ) VALUES (
        v_user_id,
        v_email,
        p_action,
        p_severity,
        p_terminal_ip,
        p_metadata
    ) RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$;


-- 4.6 Hardened Shift Punch RPCs (clock_in_shift, clock_out_shift, toggle_shift_break)
CREATE OR REPLACE FUNCTION public.clock_in_shift(
    p_terminal_id TEXT DEFAULT 'Terminal #01',
    p_notes TEXT DEFAULT NULL,
    p_profile_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_profile_id UUID;
    v_staff_name TEXT;
    v_shift public.staff_shifts%ROWTYPE;
    v_audit_id UUID;
BEGIN
    IF private.is_service_role() THEN
        v_profile_id := COALESCE(auth.uid(), p_profile_id);
    ELSE
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Must be an authenticated user to clock in.';
        END IF;

        IF NOT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Active staff profile required to clock in.';
        END IF;

        IF p_profile_id IS NOT NULL AND p_profile_id != auth.uid() AND NOT private.has_any_role(ARRAY['admin']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Cannot clock in for another staff member without admin privileges.';
        END IF;

        v_profile_id := COALESCE(p_profile_id, auth.uid());
    END IF;

    IF v_profile_id IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED'
            USING ERRCODE = '28000',
                  DETAIL = 'A valid staff profile ID is required to clock in.';
    END IF;

    SELECT COALESCE(full_name, email, 'Staff Member')
    INTO v_staff_name
    FROM public.profiles
    WHERE id = v_profile_id;

    IF v_staff_name IS NULL THEN
        v_staff_name := 'Staff Member';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.staff_shifts
        WHERE profile_id = v_profile_id
          AND status IN ('on_shift', 'break')
    ) THEN
        RAISE EXCEPTION 'ACTIVE_SHIFT_EXISTS'
            USING ERRCODE = 'P0409',
                  DETAIL = 'Active shift already in progress for this profile.';
    END IF;

    BEGIN
        INSERT INTO public.staff_shifts (
            profile_id,
            staff_name,
            terminal_id,
            clock_in,
            status,
            notes,
            created_at,
            updated_at
        ) VALUES (
            v_profile_id,
            v_staff_name,
            COALESCE(p_terminal_id, 'Terminal #01'),
            timezone('utc'::text, now()),
            'on_shift',
            p_notes,
            timezone('utc'::text, now()),
            timezone('utc'::text, now())
        )
        RETURNING * INTO v_shift;
    EXCEPTION
        WHEN unique_violation THEN
            RAISE EXCEPTION 'ACTIVE_SHIFT_EXISTS'
                USING ERRCODE = 'P0409',
                      DETAIL = 'Active shift already in progress for this profile.';
    END;

    INSERT INTO public.staff_shift_audit_logs (
        shift_id,
        profile_id,
        terminal_id,
        action,
        notes,
        created_at
    ) VALUES (
        v_shift.id,
        v_profile_id,
        v_shift.terminal_id,
        'clock_in',
        p_notes,
        timezone('utc'::text, now())
    )
    RETURNING id INTO v_audit_id;

    RETURN jsonb_build_object(
        'success', true,
        'shift', to_jsonb(v_shift),
        'audit_log_id', v_audit_id
    );
END;
$$;


CREATE OR REPLACE FUNCTION public.toggle_shift_break(
    p_shift_id UUID,
    p_profile_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_caller_id UUID;
    v_shift public.staff_shifts%ROWTYPE;
    v_previous_status TEXT;
    v_new_status TEXT;
    v_action TEXT;
    v_now TIMESTAMPTZ;
    v_audit_id UUID;
    v_new_break_seconds INTEGER;
BEGIN
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to toggle shift break.';
        END IF;

        IF NOT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Active staff profile required to toggle shift break.';
        END IF;

        v_caller_id := auth.uid();
    ELSE
        v_caller_id := COALESCE(auth.uid(), p_profile_id);
    END IF;

    SELECT * INTO v_shift
    FROM public.staff_shifts
    WHERE id = p_shift_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SHIFT_NOT_FOUND'
            USING ERRCODE = 'P0404',
                  DETAIL = format('Shift record with ID %s not found.', p_shift_id);
    END IF;

    IF NOT private.is_service_role() THEN
        IF v_shift.profile_id != v_caller_id AND NOT private.has_any_role(ARRAY['admin']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Cannot toggle break for another staff member without admin privileges.';
        END IF;
    ELSIF v_caller_id IS NOT NULL AND v_shift.profile_id != v_caller_id THEN
        RAISE EXCEPTION 'UNAUTHORIZED'
            USING ERRCODE = '42501',
                  DETAIL = 'Target shift does not belong to specified profile.';
    END IF;

    IF v_shift.status = 'completed' THEN
        RAISE EXCEPTION 'SHIFT_ALREADY_COMPLETED'
            USING ERRCODE = 'P0400',
                  DETAIL = 'Cannot toggle break on a completed shift.';
    END IF;

    v_now := timezone('utc'::text, now());
    v_previous_status := v_shift.status;
    v_new_break_seconds := COALESCE(v_shift.break_duration_seconds, 0);

    IF v_shift.status = 'on_shift' THEN
        v_new_status := 'break';
        v_action := 'break_start';
    ELSE
        v_new_status := 'on_shift';
        v_action := 'break_end';
        IF v_shift.updated_at IS NOT NULL THEN
            v_new_break_seconds := v_new_break_seconds + GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_shift.updated_at))::INTEGER);
        END IF;
    END IF;

    UPDATE public.staff_shifts
    SET status = v_new_status,
        break_duration_seconds = v_new_break_seconds,
        updated_at = v_now
    WHERE id = p_shift_id
    RETURNING * INTO v_shift;

    INSERT INTO public.staff_shift_audit_logs (
        shift_id,
        profile_id,
        terminal_id,
        action,
        created_at
    ) VALUES (
        v_shift.id,
        v_shift.profile_id,
        v_shift.terminal_id,
        v_action,
        v_now
    )
    RETURNING id INTO v_audit_id;

    RETURN jsonb_build_object(
        'success', true,
        'shift', to_jsonb(v_shift),
        'previous_status', v_previous_status,
        'current_status', v_new_status,
        'break_duration_seconds', v_new_break_seconds,
        'action', v_action,
        'audit_log_id', v_audit_id
    );
END;
$$;


CREATE OR REPLACE FUNCTION public.clock_out_shift(
    p_shift_id UUID,
    p_notes TEXT DEFAULT NULL,
    p_profile_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, private
AS $$
DECLARE
    v_caller_id UUID;
    v_shift public.staff_shifts%ROWTYPE;
    v_now TIMESTAMPTZ;
    v_duration_seconds INTEGER;
    v_hours INTEGER;
    v_minutes INTEGER;
    v_duration_formatted TEXT;
    v_audit_id UUID;
    v_final_break_seconds INTEGER;
BEGIN
    IF NOT private.is_service_role() THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'UNAUTHENTICATED'
                USING ERRCODE = '28000',
                      DETAIL = 'Authentication required to clock out of a shift.';
        END IF;

        IF NOT private.has_any_role(ARRAY['admin', 'staff', 'cashier', 'mechanic', 'inventory_clerk']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Active staff profile required to clock out of a shift.';
        END IF;

        v_caller_id := auth.uid();
    ELSE
        v_caller_id := COALESCE(auth.uid(), p_profile_id);
    END IF;

    SELECT * INTO v_shift
    FROM public.staff_shifts
    WHERE id = p_shift_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SHIFT_NOT_FOUND'
            USING ERRCODE = 'P0404',
                  DETAIL = format('Shift record with ID %s not found.', p_shift_id);
    END IF;

    IF NOT private.is_service_role() THEN
        IF v_shift.profile_id != v_caller_id AND NOT private.has_any_role(ARRAY['admin']::public.user_role[]) THEN
            RAISE EXCEPTION 'UNAUTHORIZED'
                USING ERRCODE = '42501',
                      DETAIL = 'Cannot clock out for another staff member without admin privileges.';
        END IF;
    ELSIF v_caller_id IS NOT NULL AND v_shift.profile_id != v_caller_id THEN
        RAISE EXCEPTION 'UNAUTHORIZED'
            USING ERRCODE = '42501',
                  DETAIL = 'Target shift does not belong to specified profile.';
    END IF;

    IF v_shift.status = 'completed' THEN
        RAISE EXCEPTION 'SHIFT_ALREADY_COMPLETED'
            USING ERRCODE = 'P0400',
                  DETAIL = 'Shift has already been clocked out.';
    END IF;

    v_now := timezone('utc'::text, now());
    v_final_break_seconds := COALESCE(v_shift.break_duration_seconds, 0);

    IF v_shift.status = 'break' AND v_shift.updated_at IS NOT NULL THEN
        v_final_break_seconds := v_final_break_seconds + GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_shift.updated_at))::INTEGER);
    END IF;

    v_duration_seconds := GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_shift.clock_in))::INTEGER);
    v_hours := v_duration_seconds / 3600;
    v_minutes := (v_duration_seconds % 3600) / 60;
    v_duration_formatted := format('%sh %sm', lpad(v_hours::text, 2, '0'), lpad(v_minutes::text, 2, '0'));

    UPDATE public.staff_shifts
    SET clock_out = v_now,
        duration_seconds = v_duration_seconds,
        break_duration_seconds = v_final_break_seconds,
        status = 'completed',
        notes = COALESCE(p_notes, notes),
        updated_at = v_now
    WHERE id = p_shift_id
    RETURNING * INTO v_shift;

    INSERT INTO public.staff_shift_audit_logs (
        shift_id,
        profile_id,
        terminal_id,
        action,
        notes,
        created_at
    ) VALUES (
        v_shift.id,
        v_shift.profile_id,
        v_shift.terminal_id,
        'clock_out',
        p_notes,
        v_now
    )
    RETURNING id INTO v_audit_id;

    RETURN jsonb_build_object(
        'success', true,
        'shift', to_jsonb(v_shift),
        'duration_formatted', v_duration_formatted,
        'break_duration_seconds', v_final_break_seconds,
        'audit_log_id', v_audit_id
    );
END;
$$;


-- 4.7 Explicit Function EXECUTE Revokes (PUBLIC, anon) & Minimal Grants
REVOKE ALL ON FUNCTION public.adjust_product_stock(TEXT, TEXT, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_product_stock(TEXT, TEXT, INTEGER, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.process_pos_checkout(JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_pos_checkout(JSONB, JSONB) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_moto_matcher_matrix(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_moto_matcher_matrix(UUID, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_executive_kpis(DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_executive_kpis(DATE) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_revenue_trend_7d(DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_revenue_trend_7d(DATE) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_category_pnl(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_category_pnl(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.log_security_event(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_security_event(TEXT, TEXT, TEXT, JSONB) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.clock_in_shift(TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clock_in_shift(TEXT, TEXT, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.clock_out_shift(UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clock_out_shift(UUID, TEXT, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.toggle_shift_break(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_shift_break(UUID, UUID) TO authenticated, service_role;

-- PIN hash verifier remains strictly locked to service_role ONLY
REVOKE ALL ON FUNCTION public.verify_profile_pin_hash(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_profile_pin_hash(UUID, TEXT) TO service_role;


-- ============================================================================
-- SECTION 5: DISABLE POSTGREST ANONYMOUS OPENAPI SCHEMA INTROSPECTION
-- ============================================================================
-- Together with `REVOKE USAGE ON SCHEMA public FROM anon` above (which causes
-- PostgREST `follow-privileges` mode to emit zero tables/RPCs for `anon`),
-- explicitly disable PostgREST OpenAPI root introspection on `authenticator`.

DO $$
BEGIN
    ALTER ROLE authenticator SET pgrst.openapi_mode = 'disabled';
    PERFORM pg_notify('pgrst', 'reload config');
EXCEPTION
    WHEN undefined_object OR insufficient_privilege THEN
        -- Hosted environments without SUPERUSER/authenticator ALTER privileges
        -- still block anonymous OpenAPI introspection via REVOKE USAGE ON SCHEMA public FROM anon.
        NULL;
END $$;
