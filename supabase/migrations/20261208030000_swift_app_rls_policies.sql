-- ============================================================================
-- Migration: 20261208030000_swift_app_rls_policies.sql
-- Description: Add explicit least-privilege RLS policies for the dedicated
--              runtime backend role `swift_app` (used by Prisma AI Assistant
--              tools and Spring Boot services). Because `swift_app` has
--              NOBYPASSRLS and all public tables have RLS enabled, explicit
--              role-scoped policies matching the table-level grants from
--              20261208010000_least_privilege_app_roles.sql are required so
--              server-side runtime queries are not silently filtered to 0 rows.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Mutable Domain Tables: SELECT, INSERT, UPDATE ONLY (NO DELETE)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles',
    'products',
    'motorcycle_models',
    'product_fitments',
    'labor_services',
    'pricing_rules',
    'staff_shifts',
    'service_bays',
    'work_orders'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_swift_app_select', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO swift_app USING (current_user = ''swift_app'')',
      tbl || '_swift_app_select',
      tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_swift_app_insert', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO swift_app WITH CHECK (current_user = ''swift_app'')',
      tbl || '_swift_app_insert',
      tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_swift_app_update', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO swift_app USING (current_user = ''swift_app'') WITH CHECK (current_user = ''swift_app'')',
      tbl || '_swift_app_update',
      tbl
    );
  END LOOP;
END
$$;

-- ----------------------------------------------------------------------------
-- 2. Append-Only Ledger & Audit Tables: SELECT, INSERT ONLY (NO UPDATE/DELETE)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'transactions',
    'transaction_items',
    'security_audit_logs',
    'stock_adjustment_logs',
    'pricing_rules_audit_logs',
    'service_rate_audit_logs',
    'staff_shift_audit_logs'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_swift_app_select', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO swift_app USING (current_user = ''swift_app'')',
      tbl || '_swift_app_select',
      tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_swift_app_insert', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO swift_app WITH CHECK (current_user = ''swift_app'')',
      tbl || '_swift_app_insert',
      tbl
    );
  END LOOP;
END
$$;
