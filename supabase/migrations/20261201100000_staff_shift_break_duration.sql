-- ====================================================================
-- Migration: 20261201100000_staff_shift_break_duration.sql
-- Description: Adds break_duration_seconds column to public.staff_shifts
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
