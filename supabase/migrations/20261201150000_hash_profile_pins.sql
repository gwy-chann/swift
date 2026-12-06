-- ====================================================================
-- Migration: 20261201150000_hash_profile_pins.sql
-- Description: Replace plaintext public.profiles.pin_code with salted
--              pin_hash (TEXT), backfill existing rows using pgcrypto
--              bcrypt, drop plaintext pin_code, and expose a SECURITY
--              DEFINER RPC for verifying pgcrypto-hashed PINs.
-- ====================================================================

-- 1. Ensure pgcrypto is available in extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 2. Add salted pin_hash column (TEXT) to public.profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS pin_hash TEXT;

COMMENT ON COLUMN public.profiles.pin_hash IS 'Salted hash (scrypt$ or pgcrypto bcrypt) of the staff kiosk PIN; never stores plaintext';

-- 3. Backfill existing plaintext pin_code values into salted bcrypt hashes
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'pin_code'
  ) THEN
    EXECUTE $sql$
      UPDATE public.profiles
      SET pin_hash = extensions.crypt(pin_code, extensions.gen_salt('bf', 10))
      WHERE pin_code IS NOT NULL
        AND pin_code <> ''
        AND (pin_hash IS NULL OR pin_hash = '')
    $sql$;
  END IF;
END
$$;

-- 4. Drop plaintext pin_code column so plaintext PINs are never persisted in public.profiles
ALTER TABLE public.profiles
DROP COLUMN IF EXISTS pin_code;

-- 4b. Scrub legacy plaintext pin_code from auth.users.raw_user_meta_data
UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data - 'pin_code'
WHERE raw_user_meta_data ? 'pin_code';

-- 5. SECURITY DEFINER RPC to verify pgcrypto-backfilled bcrypt PIN hashes
CREATE OR REPLACE FUNCTION public.verify_profile_pin_hash(
  p_profile_id UUID,
  p_pin TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_pin_hash TEXT;
BEGIN
  IF p_profile_id IS NULL OR p_pin IS NULL OR length(trim(p_pin)) = 0 THEN
    RETURN FALSE;
  END IF;

  SELECT pin_hash
  INTO v_pin_hash
  FROM public.profiles
  WHERE id = p_profile_id;

  IF v_pin_hash IS NULL OR v_pin_hash = '' THEN
    RETURN FALSE;
  END IF;

  IF v_pin_hash LIKE '$2%' THEN
    RETURN v_pin_hash = extensions.crypt(trim(p_pin), v_pin_hash);
  END IF;

  RETURN FALSE;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_profile_pin_hash(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_profile_pin_hash(UUID, TEXT) TO service_role;
