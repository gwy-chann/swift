-- ============================================================================
-- Migration: 20261208050000_transactions_staff_active_warranty_only_rls.sql
-- Description: Restrict expired-warranty (> 7 days) transactions strictly to
--              admin accounts. Active cashier/staff accounts can only view
--              transactions and transaction_items within the 7-day warranty
--              window (created_at >= now() - interval '7 days').
-- ============================================================================

-- 1. public.transactions
DROP POLICY IF EXISTS "transactions_select_scoped" ON public.transactions;

CREATE POLICY "transactions_select_scoped"
    ON public.transactions
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND created_at >= (SELECT now() - interval '7 days')
        )
    );

-- 2. public.transaction_items
DROP POLICY IF EXISTS "transaction_items_select_scoped" ON public.transaction_items;

CREATE POLICY "transaction_items_select_scoped"
    ON public.transaction_items
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND EXISTS (
                SELECT 1
                FROM public.transactions t
                WHERE t.id = transaction_items.transaction_id
                  AND t.created_at >= (SELECT now() - interval '7 days')
            )
        )
    );
