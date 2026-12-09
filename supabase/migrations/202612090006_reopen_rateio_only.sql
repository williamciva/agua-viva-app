-- Migration 0006: Only allow automatic reopening on reversal for `rateio` entries.
-- Extra charges (`manual_debit`, `adjustment`, etc.) are reversed cleanly without reopening.

CREATE OR REPLACE FUNCTION public.reverse_ledger_entry(
  p_entry_id text,
  p_reason text,
  p_reopen_charge boolean DEFAULT false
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
  v_reopened_id text := NULL;
  v_reverse_direction text;
  v_should_reopen boolean;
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
    RAISE EXCEPTION 'O lançamento % já foi estornado ou cancelado.', p_entry_id
      USING ERRCODE = '42501';
  END IF;

  v_reverse_direction := CASE WHEN v_entry.direction = 'debit' THEN 'credit' ELSE 'debit' END;
  v_should_reopen := COALESCE(p_reopen_charge, false) AND v_entry.type = 'rateio' AND v_entry.direction = 'debit';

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

  IF v_should_reopen THEN
    v_reopened_id := format('reopen_%s', gen_random_uuid()::text);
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
      v_reopened_id,
      v_entry.period_id,
      v_entry.member_id,
      'rateio',
      'debit',
      v_entry.amount_cents,
      0,
      v_entry.due_date,
      'pending',
      COALESCE(v_entry.reason, format('Rateio reaberto após estorno: %s', v_trimmed_reason)),
      v_entry.id,
      auth.uid()
    );
  END IF;

  PERFORM public.write_audit_log(
    'LEDGER_ENTRY_REVERSED',
    'ledger_entries',
    v_entry.id,
    CASE
      WHEN v_reopened_id IS NOT NULL THEN
        format('Rateio %s estornado (%s) e cobrança reaberta (%s)', v_entry.id, v_reversal_id, v_reopened_id)
      ELSE
        format('Lançamento %s estornado (%s)', v_entry.id, v_reversal_id)
    END,
    jsonb_build_object(
      'reversal_id', v_reversal_id,
      'reopened_entry_id', v_reopened_id,
      'reopen_charge', v_should_reopen,
      'reason', v_trimmed_reason,
      'amount_cents', v_entry.amount_cents
    )
  );

  RETURN v_reversal_id;
END;
$$;
