-- ====================================================================
-- Migration: 20261211000000_labor_services_bay_nullable.sql
-- Description: Make labor_services.bay nullable since small repair shop
--              does not allocate repair bays per catalog service.
-- ====================================================================

ALTER TABLE public.labor_services
    ALTER COLUMN bay DROP NOT NULL;

COMMENT ON TABLE public.labor_services IS 'Workshop labor services, flat rates, and durations';
