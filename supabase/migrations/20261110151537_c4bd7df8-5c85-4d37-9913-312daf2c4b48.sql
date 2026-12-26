CREATE TABLE public.radar_perfil (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  ufs text[] NOT NULL DEFAULT '{}',
  municipios text[] NOT NULL DEFAULT '{}',
  certificacoes text[] NOT NULL DEFAULT '{}',
  documentos text[] NOT NULL DEFAULT '{}',
  capacidade_entrega text,
  beneficiamento boolean NOT NULL DEFAULT false,
  termos_busca text[] NOT NULL DEFAULT ARRAY['agricultura familiar','pnae','alimentação escolar','gêneros alimentícios'],
  modalidades int[] NOT NULL DEFAULT ARRAY[8,9,12],
  monitor_ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.radar_produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  nome text NOT NULL,
  sinonimos text[] NOT NULL DEFAULT '{}',
  unidade text NOT NULL DEFAULT 'kg',
  volume_mensal jsonb NOT NULL DEFAULT '{}'::jsonb,
  origem text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.radar_fontes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  nome text NOT NULL,
  url text NOT NULL,
  tipo text NOT NULL DEFAULT 'portal',
  ativo boolean NOT NULL DEFAULT true,
  ultimo_hash text,
  ultima_verificacao timestamptz,
  ultimo_status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.radar_chamadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  chave text NOT NULL,
  origem text NOT NULL DEFAULT 'pncp',
  numero_controle_pncp text,
  cnpj_comprador text,
  ano int,
  sequencial int,
  numero text,
  orgao text,
  uf text,
  municipio text,
  objeto text,
  url_origem text,
  data_publicacao timestamptz,
  data_abertura timestamptz,
  prazo_final timestamptz,
  status text NOT NULL DEFAULT 'aberto',
  confirmada boolean NOT NULL DEFAULT true,
  itens jsonb NOT NULL DEFAULT '[]'::jsonb,
  aderencia int,
  resumo_compatibilidade text,
  extracao jsonb,
  comparacao jsonb,
  minuta text,
  pendencias jsonb NOT NULL DEFAULT '[]'::jsonb,
  revisao_status text NOT NULL DEFAULT 'nova',
  ultima_atualizacao_fonte timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, chave)
);
CREATE TABLE public.radar_chamada_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chamada_id uuid NOT NULL REFERENCES public.radar_chamadas(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  tipo text NOT NULL DEFAULT 'captura',
  hash text NOT NULL,
  url text,
  arquivos jsonb NOT NULL DEFAULT '[]'::jsonb,
  texto text,
  raw jsonb,
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.radar_execucoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  status text NOT NULL DEFAULT 'executando',
  cursor_data date,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['radar_perfil','radar_produtos','radar_fontes','radar_chamadas','radar_chamada_versoes','radar_execucoes'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "org members manage %1$s" ON public.%1$I FOR ALL TO authenticated USING (public.user_has_org_access(organization_id)) WITH CHECK (public.user_has_org_access(organization_id))', t);
  END LOOP;
END $$;

CREATE INDEX ON public.radar_chamadas (organization_id, prazo_final);
CREATE INDEX ON public.radar_chamada_versoes (chamada_id);
CREATE TRIGGER trg_radar_perfil_upd BEFORE UPDATE ON public.radar_perfil FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_radar_produtos_upd BEFORE UPDATE ON public.radar_produtos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_radar_chamadas_upd BEFORE UPDATE ON public.radar_chamadas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();