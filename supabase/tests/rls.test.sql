-- Live PostgreSQL / Supabase RLS, Triggers & Transactional RPCs Security Test Suite
-- Run inside a transaction (rolls back all test fixtures cleanly):
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.test.sql

BEGIN;

DO $$
DECLARE
  v_pending_uid uuid := '11111111-1111-1111-1111-111111111111';
  v_user_uid uuid := '22222222-2222-2222-2222-222222222222';
  v_admin_uid uuid := '33333333-3333-3333-3333-333333333333';
  v_super_uid uuid := '44444444-4444-4444-4444-444444444444';
  v_profile public.profiles%ROWTYPE;
  v_count integer;
  v_raised boolean;
  v_payment_id uuid;
  v_reversal_id text;
  v_bucket_public boolean;
  v_bucket_limit bigint;
BEGIN
  -- --------------------------------------------------------------------------
  -- 1. Verify private Storage bucket 'attachments' configuration
  -- --------------------------------------------------------------------------
  SELECT public, file_size_limit
    INTO v_bucket_public, v_bucket_limit
  FROM storage.buckets
  WHERE id = 'attachments';

  IF v_bucket_public IS DISTINCT FROM false OR v_bucket_limit IS DISTINCT FROM 2097152 THEN
    RAISE EXCEPTION 'FAIL: attachments bucket must be private with 2MB limit';
  END IF;

  -- --------------------------------------------------------------------------
  -- 2. Verify on_auth_user_created ignores spoofed role/active metadata
  -- --------------------------------------------------------------------------
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_pending_uid, 'pending@test.local', '{"full_name":"Pending User","role":"super_admin","active":true}'::jsonb),
    (v_user_uid, 'user@test.local', '{"full_name":"Active User"}'::jsonb),
    (v_admin_uid, 'admin@test.local', '{"full_name":"Admin User"}'::jsonb),
    (v_super_uid, 'super@test.local', '{"full_name":"Super Admin"}'::jsonb);

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_pending_uid;
  IF v_profile.role <> 'user' OR v_profile.active <> false THEN
    RAISE EXCEPTION 'FAIL: auto-registered user must start as role=user and active=false';
  END IF;

  -- Bootstrap test fixtures as postgres/service role
  UPDATE public.profiles SET active = true, role = 'user' WHERE id = v_user_uid;
  UPDATE public.profiles SET active = true, role = 'admin' WHERE id = v_admin_uid;
  UPDATE public.profiles SET active = true, role = 'super_admin' WHERE id = v_super_uid;

  INSERT INTO public.members (id, name, type) VALUES ('colegio', 'Colégio', 'community');
  INSERT INTO public.periods (id, label, reference_date, due_date, kind)
  VALUES ('2026-12', 'Dezembro/2026', '2026-12-01', '2027-01-05', 'regular');

  -- --------------------------------------------------------------------------
  -- 3. Test as PENDING (active = false): cannot read operational tables
  -- --------------------------------------------------------------------------
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_pending_uid::text, 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.members;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: inactive user must not read public.members';
  END IF;

  SELECT count(*) INTO v_count FROM public.periods;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: inactive user must not read public.periods';
  END IF;

  -- --------------------------------------------------------------------------
  -- 4. Test as ACTIVE USER: read allowed, write blocked
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_uid::text, 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.members;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: active user must be able to read public.members';
  END IF;

  v_raised := false;
  BEGIN
    INSERT INTO public.members (id, name, type) VALUES ('hack', 'Hack', 'residential');
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: active user must not insert into public.members';
  END IF;

  v_raised := false;
  BEGIN
    UPDATE public.app_settings SET pix_key = 'hack@pix' WHERE id = 'app';
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  -- Note: RLS UPDATE with no matching policy rows affects 0 rows rather than throwing
  SELECT count(*) INTO v_count FROM public.app_settings WHERE pix_key = 'hack@pix';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: active user must not update public.app_settings';
  END IF;

  -- --------------------------------------------------------------------------
  -- 5. Test as ADMIN: manages user, cannot manage admin/super_admin, cannot edit app_settings, cannot unlock
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_uid::text, 'role', 'authenticated')::text, true);

  -- Admin activates pending user via RPC
  PERFORM public.admin_update_user_access(v_pending_uid, true, NULL);
  SELECT active INTO v_profile.active FROM public.profiles WHERE id = v_pending_uid;
  IF NOT v_profile.active THEN
    RAISE EXCEPTION 'FAIL: admin should be able to activate a user profile';
  END IF;

  -- Admin CANNOT promote user to admin
  v_raised := false;
  BEGIN
    PERFORM public.admin_update_user_access(v_pending_uid, true, 'admin');
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: admin must not promote user to admin';
  END IF;

  -- Admin CANNOT deactivate super_admin
  v_raised := false;
  BEGIN
    PERFORM public.admin_update_user_access(v_super_uid, false, NULL);
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: admin must not deactivate super_admin';
  END IF;

  -- Admin CANNOT update app_settings
  UPDATE public.app_settings SET pix_key = 'admin-attempt' WHERE id = 'app';
  SELECT count(*) INTO v_count FROM public.app_settings WHERE pix_key = 'admin-attempt';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: admin must not update public.app_settings';
  END IF;

  -- Admin inserts cost & reading while unlocked, then closes readings
  INSERT INTO public.costs (id, period_id, category, description, amount_cents, created_by)
  VALUES ('2026-12_elec', '2026-12', 'electricity', 'Conta luz', 10000, v_admin_uid);

  PERFORM public.close_period_readings(
    '2026-12',
    10000,
    50000,
    200,
    '[{"member_id":"colegio","charge_cents":10000}]'::jsonb
  );

  -- After readings_locked=true, admin CANNOT insert another cost
  v_raised := false;
  BEGIN
    INSERT INTO public.costs (id, period_id, category, description, amount_cents, created_by)
    VALUES ('2026-12_extra', '2026-12', 'other', 'Extra', 500, v_admin_uid);
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: costs insert must be blocked when readings_locked=true';
  END IF;

  -- Admin CANNOT unlock readings
  v_raised := false;
  BEGIN
    PERFORM public.unlock_period_readings('2026-12', 'Tentativa de admin');
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: admin must not unlock readings';
  END IF;

  -- Admin CAN record payment while accounting_locked=false
  v_payment_id := public.record_ledger_payment('rateio_2026-12_colegio', 4000, '2026-12-20', 'pix', 'Parcial');
  IF v_payment_id IS NULL THEN
    RAISE EXCEPTION 'FAIL: record_ledger_payment should return payment uuid';
  END IF;

  -- Admin CAN close accounting, after which payments and reversals are blocked
  PERFORM public.close_period_accounting('2026-12');

  v_raised := false;
  BEGIN
    PERFORM public.record_ledger_payment('rateio_2026-12_colegio', 6000, '2026-12-21', 'pix', 'Saldo');
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: payment must be blocked when accounting_locked=true';
  END IF;

  -- Admin CANNOT unlock accounting
  v_raised := false;
  BEGIN
    PERFORM public.unlock_period_accounting('2026-12', 'Tentativa de admin');
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: admin must not unlock accounting';
  END IF;

  -- --------------------------------------------------------------------------
  -- 6. Test as SUPER ADMIN: anti-lockout, app_settings, unlock + audit_logs append-only
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_super_uid::text, 'role', 'authenticated')::text, true);

  -- Anti-lockout: super_admin CANNOT demote self
  v_raised := false;
  BEGIN
    PERFORM public.admin_update_user_access(v_super_uid, true, 'admin');
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: super_admin must not demote self';
  END IF;

  -- Anti-lockout: super_admin CANNOT deactivate self
  v_raised := false;
  BEGIN
    PERFORM public.admin_update_user_access(v_super_uid, false, NULL);
  EXCEPTION WHEN insufficient_privilege THEN
    v_raised := true;
  END;
  IF NOT v_raised THEN
    RAISE EXCEPTION 'FAIL: super_admin must not deactivate self';
  END IF;

  -- Super admin CAN update app_settings
  UPDATE public.app_settings SET pix_key = 'pix@aguaviva.org' WHERE id = 'app';
  SELECT count(*) INTO v_count FROM public.app_settings WHERE pix_key = 'pix@aguaviva.org';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: super_admin must be able to update app_settings';
  END IF;

  -- Super admin CAN unlock accounting with reason and reverse entry
  PERFORM public.unlock_period_accounting('2026-12', 'Correção de lançamento em atraso');
  v_reversal_id := public.reverse_ledger_entry('rateio_2026-12_colegio', 'Estorno de teste contábil');
  IF v_reversal_id IS NULL THEN
    RAISE EXCEPTION 'FAIL: reverse_ledger_entry should return reversal id';
  END IF;

  -- audit_logs is append-only (DELETE affects 0 rows)
  DELETE FROM public.audit_logs;
  SELECT count(*) INTO v_count FROM public.audit_logs;
  IF v_count = 0 THEN
    RAISE EXCEPTION 'FAIL: audit_logs must be append-only (DELETE must be denied)';
  END IF;
END;
$$;

ROLLBACK;
