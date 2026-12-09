-- Migration 0007: Narrow SECURITY DEFINER RPC to check if an email is already registered
-- Checks both auth.users and public.profiles (approved or pending) without exposing user data.

CREATE OR REPLACE FUNCTION public.check_email_registered(p_email text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE lower(trim(email)) = lower(trim(COALESCE(p_email, '')))
  )
  OR EXISTS (
    SELECT 1
    FROM auth.users
    WHERE lower(trim(COALESCE(email, ''))) = lower(trim(COALESCE(p_email, '')))
  );
$$;

GRANT EXECUTE ON FUNCTION public.check_email_registered(text) TO anon, authenticated;
