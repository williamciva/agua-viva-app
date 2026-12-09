-- Phase 2 Migration 0003: Transactional SQL RPCs (SECURITY DEFINER + SET search_path = public)
-- Enforces atomic multi-table mutations, explicit role validation, and append-only audit_logs

-- ============================================================================
-- Internal Audit Helper
-- ============================================================================

CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_action text,
  p_target_table text,
  p_target_id text,
  p_summary text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_uid uuid;
  v_actor_name text;
BEGIN
  v_actor_uid := auth.uid();
  IF v_actor_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário autenticado obrigatório para registrar auditoria.'
      USING ERRCODE = '42501';
  END IF;

  SELECT display_name INTO v_actor_name
  FROM public.profiles
  WHERE id = v_actor_uid;

  INSERT INTO public.audit_logs (
    actor_uid,
    actor_name,
    action,
    target_table,
    target_id,
    summary,
    metadata
  ) VALUES (
    v_actor_uid,
    COALESCE(v_actor_name, 'Administrador'),
    p_action,
    p_target_table,
    p_target_id,
    p_summary,
    COALESCE(p_metadata, '{}'::jsonb)
  );
END;
$$;

-- ============================================================================
-- 1. RBAC User Management RPC: admin_update_user_access
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_update_user_access(
  p_profile_id uuid,
  p_active boolean,
  p_role text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_uid uuid := auth.uid();
  v_actor_role text := public.current_user_role();
  v_target public.profiles%ROWTYPE;
  v_next_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem gerenciar acessos de usuários.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_target
  FROM public.profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil não encontrado.' USING ERRCODE = 'P0002';
  END IF;

  v_next_role := COALESCE(p_role, v_target.role);

  IF v_next_role NOT IN ('user', 'admin', 'super_admin') THEN
    RAISE EXCEPTION 'Papel inválido: %.', v_next_role USING ERRCODE = '22023';
  END IF;

  -- Anti-lockout: never allow changing own role or deactivating own account
  IF v_actor_uid = p_profile_id THEN
    IF v_next_role <> v_target.role THEN
      RAISE EXCEPTION 'Não é permitido alterar o próprio papel (proteção contra bloqueio).'
        USING ERRCODE = '42501';
    END IF;
    IF p_active = false THEN
      RAISE EXCEPTION 'Não é permitido desativar a própria conta (proteção contra bloqueio).'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Admin (non-super_admin) can only activate/deactivate 'user' accounts and cannot change roles
  IF v_actor_role = 'admin' THEN
    IF v_target.role <> 'user' OR v_next_role <> 'user' THEN
      RAISE EXCEPTION 'Apenas Super Admin pode alterar papéis ou gerenciar contas admin/super_admin.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  UPDATE public.profiles
  SET active = p_active,
      role = v_next_role
  WHERE id = p_profile_id;

  IF v_next_role <> v_target.role THEN
    PERFORM public.write_audit_log(
      'USER_ROLE_CHANGED',
      'profiles',
      p_profile_id::text,
      format('Papel de %s alterado de %s para %s', v_target.display_name, v_target.role, v_next_role),
      jsonb_build_object(
        'previous_role', v_target.role,
        'new_role', v_next_role,
        'email', v_target.email
      )
    );
  END IF;

  IF p_active <> v_target.active THEN
    PERFORM public.write_audit_log(
      CASE WHEN p_active THEN 'USER_ACTIVATED' ELSE 'USER_DEACTIVATED' END,
      'profiles',
      p_profile_id::text,
      CASE
        WHEN p_active THEN format('Conta de %s ativada', v_target.display_name)
        ELSE format('Conta de %s desativada', v_target.display_name)
      END,
      jsonb_build_object('active', p_active, 'email', v_target.email)
    );
  END IF;
END;
$$;

-- ============================================================================
-- 2. Close Period Readings & Generate Idempotent Rateio Ledger Entries
-- ============================================================================

CREATE OR REPLACE FUNCTION public.close_period_readings(
  p_period_id text,
  p_total_cost_cents integer,
  p_total_consumption_liters integer,
  p_rate_per_m3_cents integer,
  p_charges jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.periods%ROWTYPE;
  v_charge jsonb;
  v_member_id text;
  v_charge_cents integer;
  v_created_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem fechar leituras do período.'
      USING ERRCODE = '42501';
  END IF;

  IF p_total_cost_cents < 0 OR p_total_consumption_liters < 0 OR p_rate_per_m3_cents < 0 THEN
    RAISE EXCEPTION 'Totais consolidados não podem ser negativos.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_period
  FROM public.periods
  WHERE id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Período % não encontrado.', p_period_id USING ERRCODE = 'P0002';
  END IF;

  IF v_period.readings_locked THEN
    RAISE EXCEPTION 'As leituras do período % já estão fechadas.', p_period_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.allow_period_lock_change', 'true', true);

  UPDATE public.periods
  SET total_cost_cents = p_total_cost_cents,
      total_consumption_liters = p_total_consumption_liters,
      rate_per_m3_cents = p_rate_per_m3_cents,
      readings_locked = true,
      readings_closed_at = now(),
      readings_closed_by = auth.uid(),
      status = 'readings_closed'
  WHERE id = p_period_id;

  -- Baseline periods (e.g. Jul/2026) never generate rateio charges
  IF v_period.kind = 'regular' AND p_charges IS NOT NULL AND jsonb_typeof(p_charges) = 'array' THEN
    FOR v_charge IN SELECT * FROM jsonb_array_elements(p_charges)
    LOOP
      v_member_id := v_charge ->> 'member_id';
      v_charge_cents := COALESCE((v_charge ->> 'charge_cents')::integer, 0);

      IF v_member_id IS NOT NULL AND v_charge_cents > 0 THEN
        INSERT INTO public.ledger_entries (
          id,
          period_id,
          member_id,
          type,
          direction,
          amount_cents,
          paid_cents,
          due_date,
          status,
          reason,
          created_by
        ) VALUES (
          format('rateio_%s_%s', p_period_id, v_member_id),
          p_period_id,
          v_member_id,
          'rateio',
          'debit',
          v_charge_cents,
          0,
          v_period.due_date,
          'pending',
          format('Rateio de água — %s', v_period.label),
          auth.uid()
        )
        ON CONFLICT (id) DO NOTHING;

        v_created_count := v_created_count + 1;
      END IF;
    END LOOP;
  END IF;

  PERFORM public.write_audit_log(
    'PERIOD_READINGS_CLOSED',
    'periods',
    p_period_id,
    format('Leituras do período %s fechadas (%s lançamentos de rateio)', v_period.label, v_created_count),
    jsonb_build_object(
      'total_cost_cents', p_total_cost_cents,
      'total_consumption_liters', p_total_consumption_liters,
      'rate_per_m3_cents', p_rate_per_m3_cents,
      'charges_count', v_created_count
    )
  );
END;
$$;

-- ============================================================================
-- 3. Unlock Period Readings (Exclusive Super Admin + Mandatory Reason)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.unlock_period_readings(
  p_period_id text,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.periods%ROWTYPE;
  v_trimmed_reason text := trim(COALESCE(p_reason, ''));
  v_has_paid_rateio boolean;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Apenas Super Admin pode destravar leituras de um período fechado.'
      USING ERRCODE = '42501';
  END IF;

  IF length(v_trimmed_reason) < 5 THEN
    RAISE EXCEPTION 'Informe uma justificativa com pelo menos 5 caracteres para destravar.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_period
  FROM public.periods
  WHERE id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Período % não encontrado.', p_period_id USING ERRCODE = 'P0002';
  END IF;

  IF v_period.accounting_locked THEN
    RAISE EXCEPTION 'Destrave primeiro a contabilidade do período % antes de destravar as leituras.', p_period_id
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_period.readings_locked THEN
    RAISE EXCEPTION 'As leituras do período % já estão abertas.', p_period_id
      USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.ledger_entries
    WHERE period_id = p_period_id
      AND type = 'rateio'
      AND paid_cents > 0
  ) INTO v_has_paid_rateio;

  IF v_has_paid_rateio THEN
    RAISE EXCEPTION 'Não é possível destravar leituras do período % pois já existem rateios com pagamentos confirmados.', p_period_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.allow_ledger_mutation', 'true', true);
  DELETE FROM public.ledger_entries
  WHERE period_id = p_period_id
    AND type = 'rateio'
    AND paid_cents = 0;

  PERFORM set_config('app.allow_period_lock_change', 'true', true);
  UPDATE public.periods
  SET readings_locked = false,
      readings_closed_at = NULL,
      readings_closed_by = NULL,
      status = 'open'
  WHERE id = p_period_id;

  PERFORM public.write_audit_log(
    'PERIOD_READINGS_UNLOCKED',
    'periods',
    p_period_id,
    format('Leituras do período %s destravadas por Super Admin', v_period.label),
    jsonb_build_object('reason', v_trimmed_reason)
  );
END;
$$;

-- ============================================================================
-- 4. Close Period Accounting (Admin / Super Admin)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.close_period_accounting(
  p_period_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.periods%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem fechar a contabilidade do período.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_period
  FROM public.periods
  WHERE id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Período % não encontrado.', p_period_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_period.readings_locked THEN
    RAISE EXCEPTION 'Feche primeiro as leituras do período % antes de fechar a contabilidade.', p_period_id
      USING ERRCODE = '42501';
  END IF;

  IF v_period.accounting_locked THEN
    RAISE EXCEPTION 'A contabilidade do período % já está fechada.', p_period_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.allow_period_lock_change', 'true', true);
  UPDATE public.periods
  SET accounting_locked = true,
      accounting_closed_at = now(),
      accounting_closed_by = auth.uid(),
      status = 'closed'
  WHERE id = p_period_id;

  PERFORM public.write_audit_log(
    'PERIOD_ACCOUNTING_CLOSED',
    'periods',
    p_period_id,
    format('Contabilidade do período %s fechada', v_period.label),
    '{}'::jsonb
  );
END;
$$;

-- ============================================================================
-- 5. Unlock Period Accounting (Exclusive Super Admin + Mandatory Reason)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.unlock_period_accounting(
  p_period_id text,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.periods%ROWTYPE;
  v_trimmed_reason text := trim(COALESCE(p_reason, ''));
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Apenas Super Admin pode destravar a contabilidade de um período fechado.'
      USING ERRCODE = '42501';
  END IF;

  IF length(v_trimmed_reason) < 5 THEN
    RAISE EXCEPTION 'Informe uma justificativa com pelo menos 5 caracteres para destravar.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_period
  FROM public.periods
  WHERE id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Período % não encontrado.', p_period_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_period.accounting_locked THEN
    RAISE EXCEPTION 'A contabilidade do período % já está aberta.', p_period_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.allow_period_lock_change', 'true', true);
  UPDATE public.periods
  SET accounting_locked = false,
      accounting_closed_at = NULL,
      accounting_closed_by = NULL,
      status = 'readings_closed'
  WHERE id = p_period_id;

  PERFORM public.write_audit_log(
    'PERIOD_ACCOUNTING_UNLOCKED',
    'periods',
    p_period_id,
    format('Contabilidade do período %s destravada por Super Admin', v_period.label),
    jsonb_build_object('reason', v_trimmed_reason)
  );
END;
$$;

-- ============================================================================
-- 6. Record Ledger Payment (Atomic Partial / Full Settlement)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_ledger_payment(
  p_entry_id text,
  p_amount_cents integer,
  p_paid_at date,
  p_method text DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry public.ledger_entries%ROWTYPE;
  v_new_paid_cents integer;
  v_next_status text;
  v_payment_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem registrar pagamentos.'
      USING ERRCODE = '42501';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Valor do pagamento deve ser maior que zero.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_entry
  FROM public.ledger_entries
  WHERE id = p_entry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lançamento % não encontrado.', p_entry_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_accounting_unlocked(v_entry.period_id) THEN
    RAISE EXCEPTION 'A contabilidade do período % está fechada.', v_entry.period_id
      USING ERRCODE = '42501';
  END IF;

  IF v_entry.status = 'cancelled' THEN
    RAISE EXCEPTION 'Não é possível registrar pagamento em lançamento estornado.'
      USING ERRCODE = '42501';
  END IF;

  IF v_entry.direction <> 'debit' THEN
    RAISE EXCEPTION 'Pagamentos só podem ser registrados em lançamentos de débito.'
      USING ERRCODE = '22023';
  END IF;

  v_new_paid_cents := v_entry.paid_cents + p_amount_cents;
  IF v_new_paid_cents > v_entry.amount_cents THEN
    RAISE EXCEPTION 'Valor do pagamento excede o saldo restante do lançamento.'
      USING ERRCODE = '22023';
  END IF;

  v_next_status := CASE WHEN v_new_paid_cents = v_entry.amount_cents THEN 'paid' ELSE 'partial' END;

  INSERT INTO public.ledger_payments (
    entry_id,
    period_id,
    amount_cents,
    paid_at,
    method,
    note,
    recorded_by
  ) VALUES (
    v_entry.id,
    v_entry.period_id,
    p_amount_cents,
    p_paid_at,
    p_method,
    NULLIF(trim(COALESCE(p_note, '')), ''),
    auth.uid()
  )
  RETURNING id INTO v_payment_id;

  PERFORM set_config('app.allow_ledger_mutation', 'true', true);
  UPDATE public.ledger_entries
  SET paid_cents = v_new_paid_cents,
      status = v_next_status
  WHERE id = v_entry.id;

  PERFORM public.write_audit_log(
    'PAYMENT_RECORDED',
    'ledger_entries',
    v_entry.id,
    format('Pagamento de %s centavos registrado para lançamento %s', p_amount_cents, v_entry.id),
    jsonb_build_object(
      'payment_id', v_payment_id,
      'amount_cents', p_amount_cents,
      'paid_at', p_paid_at,
      'method', p_method,
      'new_paid_cents', v_new_paid_cents,
      'status', v_next_status
    )
  );

  RETURN v_payment_id;
END;
$$;

-- ============================================================================
-- 7. Reverse Ledger Entry (Atomic Reversal + Audit Trail)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reverse_ledger_entry(
  p_entry_id text,
  p_reason text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry public.ledger_entries%ROWTYPE;
  v_trimmed_reason text := trim(COALESCE(p_reason, ''));
  v_reversal_id text := format('reversal_%s', gen_random_uuid()::text);
  v_reverse_direction text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem estornar lançamentos.'
      USING ERRCODE = '42501';
  END IF;

  IF length(v_trimmed_reason) < 5 THEN
    RAISE EXCEPTION 'Informe uma justificativa com pelo menos 5 caracteres para o estorno.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_entry
  FROM public.ledger_entries
  WHERE id = p_entry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lançamento % não encontrado.', p_entry_id USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_accounting_unlocked(v_entry.period_id) THEN
    RAISE EXCEPTION 'A contabilidade do período % está fechada.', v_entry.period_id
      USING ERRCODE = '42501';
  END IF;

  IF v_entry.status = 'cancelled' THEN
    RAISE EXCEPTION 'O lançamento % já foi estornado.', p_entry_id
      USING ERRCODE = '42501';
  END IF;

  v_reverse_direction := CASE WHEN v_entry.direction = 'debit' THEN 'credit' ELSE 'debit' END;

  PERFORM set_config('app.allow_ledger_mutation', 'true', true);
  UPDATE public.ledger_entries
  SET status = 'cancelled'
  WHERE id = v_entry.id;

  INSERT INTO public.ledger_entries (
    id,
    period_id,
    member_id,
    type,
    direction,
    amount_cents,
    paid_cents,
    due_date,
    status,
    reason,
    related_entry_id,
    created_by
  ) VALUES (
    v_reversal_id,
    v_entry.period_id,
    v_entry.member_id,
    'reversal',
    v_reverse_direction,
    v_entry.amount_cents,
    v_entry.amount_cents,
    v_entry.due_date,
    'paid',
    v_trimmed_reason,
    v_entry.id,
    auth.uid()
  );

  PERFORM public.write_audit_log(
    'LEDGER_ENTRY_REVERSED',
    'ledger_entries',
    v_entry.id,
    format('Lançamento %s estornado (%s)', v_entry.id, v_reversal_id),
    jsonb_build_object(
      'reversal_id', v_reversal_id,
      'reason', v_trimmed_reason,
      'amount_cents', v_entry.amount_cents
    )
  );

  RETURN v_reversal_id;
END;
$$;

-- Grant execute permissions to authenticated users (each RPC validates role internally)
GRANT EXECUTE ON FUNCTION public.admin_update_user_access(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_period_readings(text, integer, integer, integer, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_period_readings(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_period_accounting(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_period_accounting(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_ledger_payment(text, integer, date, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_ledger_entry(text, text) TO authenticated;
