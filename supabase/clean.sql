-- Clean all operational data and Storage attachments while PRESERVING user accounts
-- (`auth.users`, `public.profiles`) and global configuration (`public.app_settings`).
-- Run this in the Supabase SQL Editor before re-running `supabase/seed.sql`.

DO $$
BEGIN
  PERFORM set_config('app.allow_period_lock_change', 'true', true);
  PERFORM set_config('app.allow_ledger_mutation', 'true', true);

  -- 1. Storage objects and attachment metadata
  DELETE FROM storage.objects WHERE bucket_id = 'attachments';
  DELETE FROM public.attachments;

  -- 2. Audit trail
  DELETE FROM public.audit_logs;

  -- 3. Accounting entries and payments
  DELETE FROM public.ledger_payments;
  UPDATE public.ledger_entries SET related_entry_id = NULL WHERE related_entry_id IS NOT NULL;
  DELETE FROM public.ledger_entries;

  -- 4. Readings, costs, and periods
  DELETE FROM public.readings;
  DELETE FROM public.costs;
  DELETE FROM public.periods;

  -- 5. Unit links and consumer units (profiles/users are preserved)
  DELETE FROM public.profile_members;
  DELETE FROM public.members;
END;
$$;
