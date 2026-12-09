-- Migration 0005: Separate cancellation of unpaid charges from reversal of paid charges
-- Unpaid entries (`paid_cents = 0`) use `cancel_ledger_entry` (marks cancelled + audit trail, no reversal credit row).
-- Paid/partial entries (`paid_cents > 0`) use `reverse_ledger_entry`.

CREATE OR REPLACE FUNCTION public.cancel_ledger_entry(
  p_entry_id text,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry public.ledger_entries%ROWTYPE;
  v_trimmed_reason text := trim(COALESCE(p_reason, ''));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem cancelar cobranças.'
      USING ERRCODE = '42501';
  END IF;

  IF length(v_trimmed_reason) < 5 THEN
    RAISE EXCEPTION 'Informe uma justificativa com pelo menos 5 caracteres para cancelar a cobrança.'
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
    RAISE EXCEPTION 'O lançamento % já está cancelado ou estornado.', p_entry_id
      USING ERRCODE = '42501';
  END IF;

  IF v_entry.paid_cents > 0 THEN
    RAISE EXCEPTION 'Cobranças que já possuem pagamento registrado devem ser estornadas, não canceladas.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.allow_ledger_mutation', 'true', true);
  UPDATE public.ledger_entries
  SET status = 'cancelled',
      reason = format('Cancelado: %s', v_trimmed_reason)
  WHERE id = v_entry.id;

  PERFORM public.write_audit_log(
    'LEDGER_ENTRY_CANCELLED',
    'ledger_entries',
    v_entry.id,
    format('Cobrança %s cancelada antes do pagamento', v_entry.id),
    jsonb_build_object(
      'reason', v_trimmed_reason,
      'amount_cents', v_entry.amount_cents,
      'previous_reason', v_entry.reason
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_ledger_entry(text, text) TO authenticated;
