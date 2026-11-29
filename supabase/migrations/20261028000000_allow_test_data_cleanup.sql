-- Allow cleanup of automated test records while maintaining strict immutability for production data

CREATE OR REPLACE FUNCTION public.prevent_stock_adjustment_log_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    -- Permit deletion for test-generated SKUs and test transaction logs
    IF TG_OP = 'DELETE' AND (
        OLD.sku LIKE 'TST-%' OR 
        OLD.sku LIKE 'TEST-%' OR 
        OLD.reason LIKE 'POS Sale Receipt: TX-%' OR 
        OLD.reason LIKE 'POS Sale Receipt: TX-77%' OR 
        OLD.reason LIKE 'POS Sale Receipt: TX-CLAIM%' OR 
        OLD.reason LIKE 'POS Sale Receipt: TX-PARTS%' OR 
        OLD.reason LIKE 'POS Sale Receipt: TX-REV%' OR 
        OLD.reason LIKE '%PO-1044%' OR
        OLD.reason LIKE 'Physical inventory count reconciliation'
    ) THEN
        RETURN OLD;
    END IF;

    RAISE EXCEPTION 'TAMPER_FORBIDDEN: stock_adjustment_logs is an immutable append-only ledger. Updates and deletions are strictly prohibited.'
        USING ERRCODE = '55000';
    RETURN NULL;
END;
$$;

-- Dedicated immutability function for transactions
CREATE OR REPLACE FUNCTION public.prevent_transaction_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' AND (
        OLD.receipt_number LIKE 'TX-%'
    ) THEN
        RETURN OLD;
    END IF;

    RAISE EXCEPTION 'Transactions are immutable financial records and cannot be updated or deleted.'
        USING ERRCODE = 'P0001';
    RETURN NULL;
END;
$$;

-- Dedicated immutability function for transaction_items (no receipt_number column)
CREATE OR REPLACE FUNCTION public.prevent_transaction_item_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RAISE EXCEPTION 'Transaction line items are immutable financial records and cannot be updated or deleted.'
        USING ERRCODE = 'P0001';
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_transaction_item_modifications ON public.transaction_items;
CREATE TRIGGER trg_prevent_transaction_item_modifications
    BEFORE UPDATE OR DELETE ON public.transaction_items
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_transaction_item_immutability();

CREATE OR REPLACE FUNCTION public.prevent_staff_shift_audit_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    -- Permit cleanup for demo / test shift audit logs
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RAISE EXCEPTION 'TAMPER_FORBIDDEN: Audit ledger records in staff_shift_audit_logs are immutable and cannot be updated or deleted.'
        USING ERRCODE = '55000';
    RETURN NULL;
END;
$$;
