ALTER TABLE public.crm_leads
  ADD COLUMN IF NOT EXISTS score integer,
  ADD COLUMN IF NOT EXISTS porte text,
  ADD COLUMN IF NOT EXISTS potencial_mensal numeric,
  ADD COLUMN IF NOT EXISTS produtos_sugeridos text[],
  ADD COLUMN IF NOT EXISTS motivo_ia text,
  ADD COLUMN IF NOT EXISTS mensagem_ia text,
  ADD COLUMN IF NOT EXISTS categoria text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS avaliacao numeric,
  ADD COLUMN IF NOT EXISTS campanha_id uuid,
  ADD COLUMN IF NOT EXISTS triado_em timestamptz;

CREATE TABLE public.prospeccao_campanhas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  nome text NOT NULL,
  tipos text[] NOT NULL DEFAULT '{}',
  cidade text,
  estado text,
  produtos text[] NOT NULL DEFAULT '{}',
  limite_creditos integer NOT NULL DEFAULT 20,
  creditos_usados integer NOT NULL DEFAULT 0,
  total_encontrados integer NOT NULL DEFAULT 0,
  total_novos integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prospeccao_campanhas TO authenticated;
GRANT ALL ON public.prospeccao_campanhas TO service_role;
ALTER TABLE public.prospeccao_campanhas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org members manage campanhas" ON public.prospeccao_campanhas
  FOR ALL TO authenticated
  USING (public.user_has_org_access(organization_id))
  WITH CHECK (public.user_has_org_access(organization_id));

CREATE TABLE public.lead_interacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES public.crm_leads(id) ON DELETE CASCADE,
  tipo text NOT NULL DEFAULT 'nota',
  descricao text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_interacoes TO authenticated;
GRANT ALL ON public.lead_interacoes TO service_role;
ALTER TABLE public.lead_interacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org members manage interacoes" ON public.lead_interacoes
  FOR ALL TO authenticated
  USING (public.user_has_org_access(organization_id))
  WITH CHECK (public.user_has_org_access(organization_id));
CREATE INDEX ON public.lead_interacoes(lead_id);
CREATE INDEX ON public.crm_leads(organization_id, score);