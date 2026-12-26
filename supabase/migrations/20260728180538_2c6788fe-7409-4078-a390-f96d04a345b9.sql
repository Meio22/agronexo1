CREATE TABLE public.member_cashflow_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  kind text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  category text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.member_cashflow_entries TO service_role;

ALTER TABLE public.member_cashflow_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages member cashflow"
ON public.member_cashflow_entries FOR ALL TO service_role
USING (true) WITH CHECK (true);

CREATE INDEX idx_member_cashflow_member_date ON public.member_cashflow_entries (member_id, entry_date DESC);

CREATE TRIGGER update_member_cashflow_entries_updated_at
BEFORE UPDATE ON public.member_cashflow_entries
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();