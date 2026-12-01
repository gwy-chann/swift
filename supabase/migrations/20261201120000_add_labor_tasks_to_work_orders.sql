-- ====================================================================
-- Migration: 20261201120000_add_labor_tasks_to_work_orders.sql
-- Description: Adds labor_tasks JSONB column to public.work_orders table
--              to persist diagnostic and labor checklist items.
-- Jira Issue: SIAA-124
-- ====================================================================

ALTER TABLE public.work_orders 
ADD COLUMN IF NOT EXISTS labor_tasks JSONB DEFAULT '[]'::jsonb NOT NULL;

COMMENT ON COLUMN public.work_orders.labor_tasks IS 'Persisted diagnostic and labor checklist items [{id, description, completed, notes, completedAt}]';
