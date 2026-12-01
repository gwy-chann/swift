-- ====================================================================
-- Migration: 20261201140000_profiles_realtime.sql
-- Description: Register public.profiles in supabase_realtime publication
--              and enable REPLICA IDENTITY FULL so staff terminals detect
--              admin account deactivation in real time and log out immediately.
-- ====================================================================

-- 1. Register public.profiles with supabase_realtime publication idempotently
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'profiles'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
    END IF;
END
$$;

-- 2. Configure Full Replica Identity to guarantee complete row context on UPDATE
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
