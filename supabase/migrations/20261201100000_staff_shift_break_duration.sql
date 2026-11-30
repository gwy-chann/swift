-- ====================================================================
-- Migration: 20261201100000_staff_shift_break_duration.sql
-- Description: Adds break_duration_seconds column to public.staff_shifts
--              and updates toggle_shift_break and clock_out_shift RPCs
--              to persist cumulative meal and rest break duration.
-- Jira Issue: SIAA-122
-- ====================================================================

-- 1. Add break_duration_seconds column to staff_shifts if not present
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'staff_shifts'
          AND column_name = 'break_duration_seconds'
    ) THEN
        ALTER TABLE public.staff_shifts
        ADD COLUMN break_duration_seconds INTEGER DEFAULT 0;

        COMMENT ON COLUMN public.staff_shifts.break_duration_seconds IS 'Cumulative break duration in seconds for meal and rest intervals (SIAA-122).';
    END IF;
END $$;

-- 2. Update toggle_shift_break to accumulate break_duration_seconds on break_end
CREATE OR REPLACE FUNCTION public.toggle_shift_break(p_shift_id uuid, p_profile_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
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
    -- 1. Extract caller identity
    v_caller_id := COALESCE(auth.uid(), p_profile_id);

    -- 2. Acquire pessimistic row lock
    SELECT * INTO v_shift
    FROM public.staff_shifts
    WHERE id = p_shift_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SHIFT_NOT_FOUND'
            USING ERRCODE = 'P0404',
                  DETAIL = format('Shift record with ID %s not found.', p_shift_id);
    END IF;

    -- 3. Verify ownership or administrative override
    IF v_caller_id IS NOT NULL AND v_shift.profile_id != v_caller_id AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'UNAUTHORIZED'
            USING ERRCODE = '42501',
                  DETAIL = 'Cannot toggle break for another staff member without admin privileges.';
    END IF;

    -- 4. Guard against completed shift
    IF v_shift.status = 'completed' THEN
        RAISE EXCEPTION 'SHIFT_ALREADY_COMPLETED'
            USING ERRCODE = 'P0400',
                  DETAIL = 'Cannot toggle break on a completed shift.';
    END IF;

    v_now := timezone('utc'::text, now());
    v_previous_status := v_shift.status;
    v_new_break_seconds := COALESCE(v_shift.break_duration_seconds, 0);

    -- 5. Determine transition
    IF v_shift.status = 'on_shift' THEN
        v_new_status := 'break';
        v_action := 'break_start';
    ELSE
        v_new_status := 'on_shift';
        v_action := 'break_end';
        -- Ending a break: accumulate the elapsed break duration since break started (updated_at)
        IF v_shift.updated_at IS NOT NULL THEN
            v_new_break_seconds := v_new_break_seconds + GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_shift.updated_at))::INTEGER);
        END IF;
    END IF;

    -- 6. Update shift status and cumulative break duration
    UPDATE public.staff_shifts
    SET status = v_new_status,
        break_duration_seconds = v_new_break_seconds,
        updated_at = v_now
    WHERE id = p_shift_id
    RETURNING * INTO v_shift;

    -- 7. Record immutable break transition audit event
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

    -- 8. Return structured payload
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
$function$;

-- 3. Update clock_out_shift to finalize break_duration_seconds if clocked out on break
CREATE OR REPLACE FUNCTION public.clock_out_shift(p_shift_id uuid, p_notes text DEFAULT NULL::text, p_profile_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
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
    -- 1. Extract caller identity
    v_caller_id := COALESCE(auth.uid(), p_profile_id);

    -- 2. Acquire pessimistic row lock on target shift
    SELECT * INTO v_shift
    FROM public.staff_shifts
    WHERE id = p_shift_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SHIFT_NOT_FOUND'
            USING ERRCODE = 'P0404',
                  DETAIL = format('Shift record with ID %s not found.', p_shift_id);
    END IF;

    -- 3. Verify ownership or administrative override
    IF v_caller_id IS NOT NULL AND v_shift.profile_id != v_caller_id AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'UNAUTHORIZED'
            USING ERRCODE = '42501',
                  DETAIL = 'Cannot clock out for another staff member without admin privileges.';
    END IF;

    -- 4. Guard against already completed shift
    IF v_shift.status = 'completed' THEN
        RAISE EXCEPTION 'SHIFT_ALREADY_COMPLETED'
            USING ERRCODE = 'P0400',
                  DETAIL = 'Shift has already been clocked out.';
    END IF;

    -- 5. Calculate authoritative server-side duration and break duration
    v_now := timezone('utc'::text, now());
    v_final_break_seconds := COALESCE(v_shift.break_duration_seconds, 0);

    -- If clocked out while still on break, finalize the in-progress break duration
    IF v_shift.status = 'break' AND v_shift.updated_at IS NOT NULL THEN
        v_final_break_seconds := v_final_break_seconds + GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_shift.updated_at))::INTEGER);
    END IF;

    v_duration_seconds := GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_shift.clock_in))::INTEGER);
    v_hours := v_duration_seconds / 3600;
    v_minutes := (v_duration_seconds % 3600) / 60;
    v_duration_formatted := format('%sh %sm', lpad(v_hours::text, 2, '0'), lpad(v_minutes::text, 2, '0'));

    -- 6. Update shift record to completed
    UPDATE public.staff_shifts
    SET clock_out = v_now,
        duration_seconds = v_duration_seconds,
        break_duration_seconds = v_final_break_seconds,
        status = 'completed',
        notes = COALESCE(p_notes, notes),
        updated_at = v_now
    WHERE id = p_shift_id
    RETURNING * INTO v_shift;

    -- 7. Record immutable clock_out audit event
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

    -- 8. Return structured payload
    RETURN jsonb_build_object(
        'success', true,
        'shift', to_jsonb(v_shift),
        'duration_formatted', v_duration_formatted,
        'break_duration_seconds', v_final_break_seconds,
        'audit_log_id', v_audit_id
    );
END;
$function$;
