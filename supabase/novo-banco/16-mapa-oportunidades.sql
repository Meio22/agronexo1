-- Mapa de Oportunidades: preços levantados no mercado e histórico mensal do preço da cooperativa.
-- Pode ser rodado de novo sem perder dados.
BEGIN;

CREATE TABLE IF NOT EXISTS public.mercado_precos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES public.crm_leads(id) ON DELETE SET NULL,
  -- Nome, categoria e cidade ficam copiados: o preço continua valendo se o lead for apagado.
  estabelecimento text,
  categoria text,
  cidade text,
  uf text CHECK (uf ~ '^[A-Z]{2}$'),
  tipo text NOT NULL CHECK (tipo IN ('varejo', 'atacado', 'referencia')),
  preco numeric NOT NULL CHECK (preco > 0),
  quantidade numeric NOT NULL DEFAULT 1 CHECK (quantidade > 0),
  unidade text NOT NULL,
  -- Quantas unidades do produto cabem em uma "unidade" informada (preço por g de um produto em kg = 0,001).
  fator numeric NOT NULL DEFAULT 1 CHECK (fator > 0),
  unidade_produto text NOT NULL,
  preco_unitario numeric GENERATED ALWAYS AS (round(preco / (quantidade * fator), 4)) STORED,
  fonte text NOT NULL CHECK (btrim(fonte) <> ''),
  fonte_url text CHECK (fonte_url ~* '^https?://'),
  trecho text,
  data_coleta date NOT NULL,
  -- Dia em que o preço valia. Só difere da coleta em publicações antigas e referências de meses passados.
  data_referencia date NOT NULL,
  origem text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'ia')),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mercado_precos_datas CHECK (data_referencia <= data_coleta),
  -- Preço de loja ou atacado sem cidade não entra na média do território.
  CONSTRAINT mercado_precos_local CHECK (tipo = 'referencia' OR (cidade IS NOT NULL AND uf IS NOT NULL)),
  CONSTRAINT mercado_precos_ia_com_fonte CHECK (origem = 'manual' OR (fonte_url IS NOT NULL AND trecho IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS mercado_precos_sem_repetir ON public.mercado_precos
  (organization_id, product_id, tipo, data_referencia, COALESCE(lead_id, '00000000-0000-0000-0000-000000000000'::uuid),
   lower(COALESCE(estabelecimento, '')), lower(fonte), preco, quantidade, unidade);
CREATE INDEX IF NOT EXISTS mercado_precos_org_data ON public.mercado_precos (organization_id, data_referencia DESC);
CREATE INDEX IF NOT EXISTS mercado_precos_lead ON public.mercado_precos (lead_id);
CREATE INDEX IF NOT EXISTS mercado_precos_produto ON public.mercado_precos (product_id);

CREATE TABLE IF NOT EXISTS public.produtos_preco_mensal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  mes date NOT NULL CHECK (EXTRACT(day FROM mes) = 1),
  preco numeric NOT NULL CHECK (preco > 0),
  unidade text NOT NULL,
  -- cadastro = gravado quando o preço do produto muda; informado = mês passado preenchido pela cooperativa
  origem text NOT NULL DEFAULT 'informado' CHECK (origem IN ('cadastro', 'informado')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, mes)
);
CREATE INDEX IF NOT EXISTS produtos_preco_mensal_org ON public.produtos_preco_mensal (organization_id, mes);

ALTER TABLE public.mercado_precos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produtos_preco_mensal ENABLE ROW LEVEL SECURITY;

-- O produto e o lead precisam ser da mesma cooperativa do registro.
DROP POLICY IF EXISTS "Cooperativa gerencia" ON public.mercado_precos;
CREATE POLICY "Cooperativa gerencia" ON public.mercado_precos FOR ALL TO authenticated
  USING (public.user_has_org_access(organization_id))
  WITH CHECK (public.user_has_org_access(organization_id)
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.organization_id = mercado_precos.organization_id)
    AND (lead_id IS NULL OR EXISTS (SELECT 1 FROM public.crm_leads l WHERE l.id = lead_id AND l.organization_id = mercado_precos.organization_id)));
DROP POLICY IF EXISTS "Cooperativa gerencia" ON public.produtos_preco_mensal;
CREATE POLICY "Cooperativa gerencia" ON public.produtos_preco_mensal FOR ALL TO authenticated
  USING (public.user_has_org_access(organization_id))
  WITH CHECK (public.user_has_org_access(organization_id)
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.organization_id = produtos_preco_mensal.organization_id));

REVOKE ALL ON public.mercado_precos, public.produtos_preco_mensal FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mercado_precos, public.produtos_preco_mensal TO authenticated;
GRANT ALL ON public.mercado_precos, public.produtos_preco_mensal TO service_role;

-- Guarda o preço do cadastro no mês corrente (São Paulo). Vale o último preço do mês.
CREATE OR REPLACE FUNCTION public.guardar_preco_mensal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.organization_id IS NULL OR COALESCE(NEW.price_per_unit, 0) <= 0 THEN RETURN NEW; END IF;
  INSERT INTO produtos_preco_mensal (organization_id, product_id, mes, preco, unidade, origem)
  VALUES (NEW.organization_id, NEW.id, date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date, NEW.price_per_unit, NEW.unit, 'cadastro')
  ON CONFLICT (product_id, mes) DO UPDATE SET preco = EXCLUDED.preco, unidade = EXCLUDED.unidade, origem = 'cadastro', updated_at = now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guardar_preco_mensal() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guardar_preco_mensal ON public.products;
CREATE TRIGGER guardar_preco_mensal AFTER INSERT OR UPDATE OF price_per_unit, unit ON public.products
FOR EACH ROW EXECUTE FUNCTION public.guardar_preco_mensal();

-- Ponto de partida: só o preço de hoje. O de meses passados não é conhecido e não é presumido.
INSERT INTO public.produtos_preco_mensal (organization_id, product_id, mes, preco, unidade, origem)
SELECT organization_id, id, date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date, price_per_unit, unit, 'cadastro'
FROM public.products WHERE organization_id IS NOT NULL AND is_active AND price_per_unit > 0
  AND NOT EXISTS (SELECT 1 FROM public.produtos_preco_mensal m WHERE m.product_id = products.id)
ON CONFLICT (product_id, mes) DO NOTHING;

COMMIT;
NOTIFY pgrst, 'reload schema';
