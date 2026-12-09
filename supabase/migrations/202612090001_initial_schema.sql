-- Phase 2 Migration 0001: Initial relational schema, constraints, indexes and defaults
-- Source of truth: SPEC.md v2.0 (Section 6)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared trigger function to maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. public.profiles (access accounts, separated from physical consumer units)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text NOT NULL,
  avatar_url text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('super_admin', 'admin', 'user')),
  active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. public.members (physical consumer units / water meters)
CREATE TABLE IF NOT EXISTS public.members (
  id text PRIMARY KEY,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('residential', 'community')),
  phone text,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_members_updated_at
  BEFORE UPDATE ON public.members
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. public.profile_members (N:N association between access accounts and consumer units)
CREATE TABLE IF NOT EXISTS public.profile_members (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_id text NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, member_id)
);

-- 4. public.periods (monthly billing cycles, ID format YYYY-MM)
CREATE TABLE IF NOT EXISTS public.periods (
  id text PRIMARY KEY CHECK (id ~ '^\d{4}-\d{2}$'),
  label text NOT NULL,
  reference_date date NOT NULL,
  due_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('baseline', 'regular')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'readings_closed', 'closed')),
  readings_locked boolean NOT NULL DEFAULT false,
  readings_closed_at timestamptz,
  readings_closed_by uuid REFERENCES public.profiles(id),
  accounting_locked boolean NOT NULL DEFAULT false,
  accounting_closed_at timestamptz,
  accounting_closed_by uuid REFERENCES public.profiles(id),
  total_cost_cents integer NOT NULL DEFAULT 0 CHECK (total_cost_cents >= 0),
  total_consumption_liters integer NOT NULL DEFAULT 0 CHECK (total_consumption_liters >= 0),
  rate_per_m3_cents integer NOT NULL DEFAULT 0 CHECK (rate_per_m3_cents >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_locks_order CHECK (NOT (accounting_locked AND NOT readings_locked))
);

CREATE TRIGGER trg_periods_updated_at
  BEFORE UPDATE ON public.periods
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. public.costs (monthly expenses by category)
CREATE TABLE IF NOT EXISTS public.costs (
  id text PRIMARY KEY,
  period_id text NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT,
  category text NOT NULL CHECK (category IN ('electricity', 'maintenance', 'operational', 'other')),
  description text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_costs_updated_at
  BEFORE UPDATE ON public.costs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. public.readings (meter readings in integer liters)
CREATE TABLE IF NOT EXISTS public.readings (
  id text PRIMARY KEY,
  period_id text NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT,
  member_id text NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  previous_reading_liters integer NOT NULL DEFAULT 0 CHECK (previous_reading_liters >= 0),
  current_reading_liters integer NOT NULL CHECK (current_reading_liters >= 0),
  is_initial_reading boolean NOT NULL DEFAULT false,
  meter_replaced boolean NOT NULL DEFAULT false,
  lower_than_previous_confirmed boolean NOT NULL DEFAULT false,
  previous_meter_final_liters integer CHECK (previous_meter_final_liters IS NULL OR previous_meter_final_liters >= 0),
  new_meter_initial_liters integer CHECK (new_meter_initial_liters IS NULL OR new_meter_initial_liters >= 0),
  consumption_liters integer NOT NULL DEFAULT 0 CHECK (consumption_liters >= 0),
  notes text,
  updated_by uuid NOT NULL REFERENCES public.profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_readings_period_member UNIQUE (period_id, member_id)
);

CREATE TRIGGER trg_readings_updated_at
  BEFORE UPDATE ON public.readings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 7. public.ledger_entries (apportionments, manual entries, adjustments, reversals)
CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id text PRIMARY KEY,
  period_id text NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT,
  member_id text NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  type text NOT NULL CHECK (type IN ('rateio', 'manual_debit', 'manual_credit', 'adjustment', 'reversal')),
  direction text NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  paid_cents integer NOT NULL DEFAULT 0 CHECK (paid_cents >= 0 AND paid_cents <= amount_cents),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'cancelled')),
  reason text,
  related_entry_id text REFERENCES public.ledger_entries(id),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_manual_reason CHECK (
    type = 'rateio' OR (reason IS NOT NULL AND length(trim(reason)) >= 5)
  )
);

CREATE TRIGGER trg_ledger_entries_updated_at
  BEFORE UPDATE ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 8. public.ledger_payments (partial and full settlements)
CREATE TABLE IF NOT EXISTS public.ledger_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id text NOT NULL REFERENCES public.ledger_entries(id) ON DELETE RESTRICT,
  period_id text NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  paid_at date NOT NULL,
  method text CHECK (method IS NULL OR method IN ('pix', 'cash', 'transfer', 'other')),
  note text,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. public.attachments (metadata for files stored in private Storage bucket 'attachments')
CREATE TABLE IF NOT EXISTS public.attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id text NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT,
  entity_type text NOT NULL CHECK (entity_type IN ('reading', 'cost', 'payment')),
  entity_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('meter_current', 'meter_old', 'meter_new', 'cost_receipt', 'payment_receipt')),
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('image/webp', 'image/jpeg', 'image/png', 'application/pdf')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  caption text,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id),
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_pdf_only_for_cost_or_payment CHECK (
    mime_type <> 'application/pdf' OR entity_type IN ('cost', 'payment')
  )
);

-- 10. public.audit_logs (append-only audit trail)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_uid uuid NOT NULL REFERENCES public.profiles(id),
  actor_name text NOT NULL,
  action text NOT NULL,
  target_table text NOT NULL,
  target_id text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. public.app_settings (singleton configuration editable exclusively by super_admin)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'app' CHECK (id = 'app'),
  association_name text NOT NULL DEFAULT 'Água Viva Campo Novo',
  default_due_days integer NOT NULL DEFAULT 35 CHECK (default_due_days > 0),
  pix_key text,
  pix_receiver_name text,
  updated_by uuid REFERENCES public.profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.app_settings (id, association_name, default_due_days)
VALUES ('app', 'Água Viva Campo Novo', 35)
ON CONFLICT (id) DO NOTHING;

-- Performance indexes (SPEC Section 6.2)
CREATE INDEX IF NOT EXISTS idx_costs_period_category ON public.costs (period_id, category);
CREATE INDEX IF NOT EXISTS idx_readings_period_member ON public.readings (period_id, member_id);
CREATE INDEX IF NOT EXISTS idx_readings_member_period_desc ON public.readings (member_id, period_id DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_period_member ON public.ledger_entries (period_id, member_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_member_created_desc ON public.ledger_entries (member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_status_due_date ON public.ledger_entries (status, due_date);
CREATE INDEX IF NOT EXISTS idx_ledger_payments_entry_id ON public.ledger_payments (entry_id);
CREATE INDEX IF NOT EXISTS idx_attachments_entity ON public.attachments (entity_type, entity_id, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_desc ON public.audit_logs (created_at DESC);
