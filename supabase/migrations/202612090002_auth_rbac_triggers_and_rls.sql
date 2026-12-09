-- Phase 2 Migration 0002: Auth onboarding trigger, RBAC helpers, guard triggers,
-- Row Level Security (RLS) for all tables, and private Storage bucket 'attachments'

-- ============================================================================
-- 1. RBAC & Lock Helper Functions (SECURITY DEFINER + SET search_path = public)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
    AND active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'super_admin'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'super_admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_readings_unlocked(p_period_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.periods
    WHERE id = p_period_id
      AND readings_locked = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_accounting_unlocked(p_period_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.periods
    WHERE id = p_period_id
      AND accounting_locked = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_target_profile_user_role(p_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_profile_id
      AND role = 'user'
  );
$$;

-- Validates storage path `{period_id}/{entity_type}/{entity_id}/{filename}` against period locks
CREATE OR REPLACE FUNCTION public.is_storage_attachment_unlocked(p_object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_parts text[];
  v_period_id text;
  v_entity_type text;
BEGIN
  v_parts := string_to_array(p_object_name, '/');
  IF array_length(v_parts, 1) <> 4 THEN
    RETURN false;
  END IF;

  v_period_id := v_parts[1];
  v_entity_type := v_parts[2];

  IF v_entity_type IN ('reading', 'cost') THEN
    RETURN public.is_readings_unlocked(v_period_id);
  ELSIF v_entity_type = 'payment' THEN
    RETURN public.is_accounting_unlocked(v_period_id);
  END IF;

  RETURN false;
END;
$$;

-- ============================================================================
-- 2. Onboarding Trigger: Always create new profiles with role='user', active=false
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_display_name text;
  v_avatar_url text;
BEGIN
  v_email := COALESCE(NEW.email, '');
  v_display_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(split_part(v_email, '@', 1), ''),
    'Usuário'
  );
  v_avatar_url := NULLIF(trim(NEW.raw_user_meta_data ->> 'avatar_url'), '');

  INSERT INTO public.profiles (id, email, display_name, avatar_url, role, active)
  VALUES (NEW.id, v_email, v_display_name, v_avatar_url, 'user', false)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- 3. Security Guard Triggers (Anti-Lockout, RBAC Hierarchy, Immutability)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.guard_profiles_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_uid uuid;
  v_actor_role text;
BEGIN
  v_actor_uid := auth.uid();

  -- Allow service_role / postgres migrations / local seed script without JWT
  IF v_actor_uid IS NULL THEN
    RETURN NEW;
  END IF;

  v_actor_role := public.current_user_role();

  -- Protect against self-demotion or self-deactivation (anti-lockout for all roles, including super_admin)
  IF v_actor_uid = OLD.id THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Não é permitido alterar o próprio papel (proteção contra bloqueio).'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.active = false AND OLD.active = true THEN
      RAISE EXCEPTION 'Não é permitido desativar a própria conta (proteção contra bloqueio).'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Regular user (or inactive user) updating own profile: only display_name and avatar_url allowed
  IF v_actor_role IS NULL OR v_actor_role = 'user' THEN
    IF v_actor_uid <> OLD.id THEN
      RAISE EXCEPTION 'Permissão negada para alterar outro perfil.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.active IS DISTINCT FROM OLD.active
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Usuário comum não pode alterar papel, status ativo ou e-mail.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Admin (non-super_admin) can only manage profiles with role='user' and cannot change roles
  IF v_actor_role = 'admin' THEN
    IF v_actor_uid = OLD.id THEN
      IF NEW.role IS DISTINCT FROM OLD.role
         OR NEW.active IS DISTINCT FROM OLD.active
         OR NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Administrador não pode alterar o próprio papel, status ou e-mail.'
          USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    END IF;

    IF OLD.role <> 'user' OR NEW.role <> 'user' THEN
      RAISE EXCEPTION 'Apenas Super Admin pode alterar perfis admin/super_admin ou mudar papéis.'
        USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
  END IF;

  -- Super Admin updating other users is allowed (self-lockout already blocked above)
  IF v_actor_role = 'super_admin' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Permissão negada.' USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profiles_update ON public.profiles;
CREATE TRIGGER trg_guard_profiles_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profiles_update();

-- Prevent direct lock tampering on public.periods outside transactional RPCs
CREATE OR REPLACE FUNCTION public.guard_periods_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR current_setting('app.allow_period_lock_change', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF NEW.readings_locked IS DISTINCT FROM OLD.readings_locked
     OR NEW.accounting_locked IS DISTINCT FROM OLD.accounting_locked
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.readings_closed_at IS DISTINCT FROM OLD.readings_closed_at
     OR NEW.readings_closed_by IS DISTINCT FROM OLD.readings_closed_by
     OR NEW.accounting_closed_at IS DISTINCT FROM OLD.accounting_closed_at
     OR NEW.accounting_closed_by IS DISTINCT FROM OLD.accounting_closed_by
     OR NEW.total_cost_cents IS DISTINCT FROM OLD.total_cost_cents
     OR NEW.total_consumption_liters IS DISTINCT FROM OLD.total_consumption_liters
     OR NEW.rate_per_m3_cents IS DISTINCT FROM OLD.rate_per_m3_cents
     OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.reference_date IS DISTINCT FROM OLD.reference_date THEN
    RAISE EXCEPTION 'Alterações de fechamento, destravamento ou consolidação do período devem usar as RPCs autorizadas.'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.readings_locked = true THEN
    RAISE EXCEPTION 'Não é possível editar metadados de um período com leituras travadas.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_periods_update ON public.periods;
CREATE TRIGGER trg_guard_periods_update
  BEFORE UPDATE ON public.periods
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_periods_update();

-- Prevent changing period_id on child records
CREATE OR REPLACE FUNCTION public.guard_immutable_period_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.period_id IS DISTINCT FROM OLD.period_id THEN
    RAISE EXCEPTION 'Não é permitido alterar period_id de um registro existente.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_costs_immutable_period ON public.costs;
CREATE TRIGGER trg_costs_immutable_period
  BEFORE UPDATE ON public.costs
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_immutable_period_id();

DROP TRIGGER IF EXISTS trg_readings_immutable_period ON public.readings;
CREATE TRIGGER trg_readings_immutable_period
  BEFORE UPDATE ON public.readings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_immutable_period_id();

DROP TRIGGER IF EXISTS trg_ledger_entries_immutable_period ON public.ledger_entries;
CREATE TRIGGER trg_ledger_entries_immutable_period
  BEFORE UPDATE ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_immutable_period_id();

DROP TRIGGER IF EXISTS trg_ledger_payments_immutable_period ON public.ledger_payments;
CREATE TRIGGER trg_ledger_payments_immutable_period
  BEFORE UPDATE ON public.ledger_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_immutable_period_id();

-- Immutability after payment on public.ledger_entries
CREATE OR REPLACE FUNCTION public.guard_ledger_entry_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR current_setting('app.allow_ledger_mutation', true) = 'true' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.paid_cents > 0 OR OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Lançamentos pagos ou estornados são imutáveis. Utilize estorno e novo lançamento com justificativa.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF NEW.paid_cents IS DISTINCT FROM OLD.paid_cents THEN
    RAISE EXCEPTION 'Atualizações de pagamento devem usar a RPC record_ledger_payment.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_ledger_entry_mutation ON public.ledger_entries;
CREATE TRIGGER trg_guard_ledger_entry_mutation
  BEFORE UPDATE OR DELETE ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_ledger_entry_mutation();

-- ============================================================================
-- 4. Enable Row Level Security (RLS) on All Public Tables
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- public.profiles policies
-- ----------------------------------------------------------------------------
CREATE POLICY profiles_select_self_or_admin
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

-- Direct client INSERT is blocked; trigger on_auth_user_created inserts profiles
CREATE POLICY profiles_insert_deny
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (false);

CREATE POLICY profiles_update_self_or_rbac
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR (public.is_admin() AND role = 'user')
  )
  WITH CHECK (
    id = auth.uid()
    OR public.is_super_admin()
    OR (public.is_admin() AND role = 'user')
  );

CREATE POLICY profiles_delete_deny
  ON public.profiles FOR DELETE
  TO authenticated
  USING (false);

-- ----------------------------------------------------------------------------
-- public.profile_members policies
-- ----------------------------------------------------------------------------
CREATE POLICY profile_members_select_self_or_admin
  ON public.profile_members FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid() OR public.is_admin());

CREATE POLICY profile_members_insert_rbac
  ON public.profile_members FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (public.is_admin() AND public.is_target_profile_user_role(profile_id))
  );

CREATE POLICY profile_members_update_rbac
  ON public.profile_members FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin()
    OR (public.is_admin() AND public.is_target_profile_user_role(profile_id))
  )
  WITH CHECK (
    public.is_super_admin()
    OR (public.is_admin() AND public.is_target_profile_user_role(profile_id))
  );

CREATE POLICY profile_members_delete_rbac
  ON public.profile_members FOR DELETE
  TO authenticated
  USING (
    public.is_super_admin()
    OR (public.is_admin() AND public.is_target_profile_user_role(profile_id))
  );

-- ----------------------------------------------------------------------------
-- public.members policies
-- ----------------------------------------------------------------------------
CREATE POLICY members_select_active
  ON public.members FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY members_insert_admin
  ON public.members FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY members_update_admin
  ON public.members FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY members_delete_admin
  ON public.members FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- public.periods policies
-- ----------------------------------------------------------------------------
CREATE POLICY periods_select_active
  ON public.periods FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY periods_insert_admin_unlocked
  ON public.periods FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND readings_locked = false
    AND accounting_locked = false
    AND status = 'open'
  );

CREATE POLICY periods_update_admin_unlocked
  ON public.periods FOR UPDATE
  TO authenticated
  USING (public.is_admin() AND readings_locked = false)
  WITH CHECK (public.is_admin() AND readings_locked = false AND accounting_locked = false);

CREATE POLICY periods_delete_deny
  ON public.periods FOR DELETE
  TO authenticated
  USING (false);

-- ----------------------------------------------------------------------------
-- public.costs policies
-- ----------------------------------------------------------------------------
CREATE POLICY costs_select_active
  ON public.costs FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY costs_insert_admin_unlocked
  ON public.costs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND public.is_readings_unlocked(period_id));

CREATE POLICY costs_update_admin_unlocked
  ON public.costs FOR UPDATE
  TO authenticated
  USING (public.is_admin() AND public.is_readings_unlocked(period_id))
  WITH CHECK (public.is_admin() AND public.is_readings_unlocked(period_id));

CREATE POLICY costs_delete_admin_unlocked
  ON public.costs FOR DELETE
  TO authenticated
  USING (public.is_admin() AND public.is_readings_unlocked(period_id));

-- ----------------------------------------------------------------------------
-- public.readings policies
-- ----------------------------------------------------------------------------
CREATE POLICY readings_select_active
  ON public.readings FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY readings_insert_admin_unlocked
  ON public.readings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND public.is_readings_unlocked(period_id));

CREATE POLICY readings_update_admin_unlocked
  ON public.readings FOR UPDATE
  TO authenticated
  USING (public.is_admin() AND public.is_readings_unlocked(period_id))
  WITH CHECK (public.is_admin() AND public.is_readings_unlocked(period_id));

CREATE POLICY readings_delete_admin_unlocked
  ON public.readings FOR DELETE
  TO authenticated
  USING (public.is_admin() AND public.is_readings_unlocked(period_id));

-- ----------------------------------------------------------------------------
-- public.ledger_entries policies
-- ----------------------------------------------------------------------------
CREATE POLICY ledger_entries_select_active
  ON public.ledger_entries FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY ledger_entries_insert_admin_unlocked
  ON public.ledger_entries FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND public.is_accounting_unlocked(period_id));

CREATE POLICY ledger_entries_update_admin_unlocked
  ON public.ledger_entries FOR UPDATE
  TO authenticated
  USING (public.is_admin() AND public.is_accounting_unlocked(period_id))
  WITH CHECK (public.is_admin() AND public.is_accounting_unlocked(period_id));

CREATE POLICY ledger_entries_delete_admin_unlocked
  ON public.ledger_entries FOR DELETE
  TO authenticated
  USING (public.is_admin() AND public.is_accounting_unlocked(period_id));

-- ----------------------------------------------------------------------------
-- public.ledger_payments policies
-- ----------------------------------------------------------------------------
CREATE POLICY ledger_payments_select_active
  ON public.ledger_payments FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY ledger_payments_insert_admin_unlocked
  ON public.ledger_payments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND public.is_accounting_unlocked(period_id));

CREATE POLICY ledger_payments_update_deny
  ON public.ledger_payments FOR UPDATE
  TO authenticated
  USING (false);

CREATE POLICY ledger_payments_delete_deny
  ON public.ledger_payments FOR DELETE
  TO authenticated
  USING (false);

-- ----------------------------------------------------------------------------
-- public.attachments policies
-- ----------------------------------------------------------------------------
CREATE POLICY attachments_select_active
  ON public.attachments FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY attachments_insert_admin_unlocked
  ON public.attachments FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND size_bytes <= 2097152
    AND (
      (entity_type IN ('reading', 'cost') AND public.is_readings_unlocked(period_id))
      OR (entity_type = 'payment' AND public.is_accounting_unlocked(period_id))
    )
  );

CREATE POLICY attachments_update_deny
  ON public.attachments FOR UPDATE
  TO authenticated
  USING (false);

CREATE POLICY attachments_delete_admin_unlocked
  ON public.attachments FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    AND (
      (entity_type IN ('reading', 'cost') AND public.is_readings_unlocked(period_id))
      OR (entity_type = 'payment' AND public.is_accounting_unlocked(period_id))
    )
  );

-- ----------------------------------------------------------------------------
-- public.audit_logs policies (append-only)
-- ----------------------------------------------------------------------------
CREATE POLICY audit_logs_select_admin
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY audit_logs_insert_admin
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin() AND actor_uid = auth.uid());

CREATE POLICY audit_logs_update_deny
  ON public.audit_logs FOR UPDATE
  TO authenticated
  USING (false);

CREATE POLICY audit_logs_delete_deny
  ON public.audit_logs FOR DELETE
  TO authenticated
  USING (false);

-- ----------------------------------------------------------------------------
-- public.app_settings policies (super_admin write only)
-- ----------------------------------------------------------------------------
CREATE POLICY app_settings_select_active
  ON public.app_settings FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY app_settings_insert_super_admin
  ON public.app_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

CREATE POLICY app_settings_update_super_admin
  ON public.app_settings FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY app_settings_delete_deny
  ON public.app_settings FOR DELETE
  TO authenticated
  USING (false);

-- ============================================================================
-- 5. Private Supabase Storage Bucket 'attachments' + storage.objects RLS
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attachments',
  'attachments',
  false,
  2097152,
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf'];

DROP POLICY IF EXISTS storage_attachments_select_active ON storage.objects;
CREATE POLICY storage_attachments_select_active
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'attachments' AND public.is_active_user());

DROP POLICY IF EXISTS storage_attachments_insert_admin_unlocked ON storage.objects;
CREATE POLICY storage_attachments_insert_admin_unlocked
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'attachments'
    AND public.is_admin()
    AND public.is_storage_attachment_unlocked(name)
  );

DROP POLICY IF EXISTS storage_attachments_update_deny ON storage.objects;
CREATE POLICY storage_attachments_update_deny
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'attachments' AND false);

DROP POLICY IF EXISTS storage_attachments_delete_admin_unlocked ON storage.objects;
CREATE POLICY storage_attachments_delete_admin_unlocked
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'attachments'
    AND public.is_admin()
    AND public.is_storage_attachment_unlocked(name)
  );
