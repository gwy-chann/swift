-- ============================================================================
-- Migration: 20261208040000_transactions_warranty_window_rls.sql
-- Description: Allow active cashier/staff users to view store-wide transactions
--              and transaction_items within the 7-day warranty window (in addition
--              to all of their own punched transactions), so shop-floor staff can
--              verify 7-day part warranties and reprint receipts for any customer
--              while keeping full historical sales restricted to admins and
--              can_view_reports holders.
-- ============================================================================

-- 1. public.transactions
DROP POLICY IF EXISTS "transactions_select_scoped" ON public.transactions;

CREATE POLICY "transactions_select_scoped"
    ON public.transactions
    FOR SELECT
    TO authenticated
    USING (
        (SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))
        OR (SELECT private.has_permission('can_view_reports'))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND (
                cashier_id = (SELECT auth.uid())
                OR created_at >= (SELECT now() - interval '7 days')
            )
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
        OR (SELECT private.has_permission('can_view_reports'))
        OR (
            (SELECT private.has_any_role(ARRAY['cashier', 'staff']::public.user_role[]))
            AND EXISTS (
                SELECT 1
                FROM public.transactions t
                WHERE t.id = transaction_items.transaction_id
                  AND (
                      t.cashier_id = (SELECT auth.uid())
                      OR t.created_at >= (SELECT now() - interval '7 days')
                  )
            )
        )
    );
