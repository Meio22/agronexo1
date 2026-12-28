-- Boletos no formato da API v3 do Asaas: referência própria, carnê, desconto, juros, multa e ambiente. Rodar depois do 10. Pode ser rodado de novo.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cobrancas_boletos' AND column_name = 'boleto_url') THEN
    ALTER TABLE public.cobrancas_boletos RENAME COLUMN boleto_url TO bank_slip_url;
    ALTER TABLE public.cobrancas_boletos RENAME COLUMN linha_digitavel TO identification_field;
  END IF;
END $$;

ALTER TABLE public.cooperativa_assinaturas
  ADD COLUMN IF NOT EXISTS desconto_padrao jsonb CHECK (jsonb_typeof(desconto_padrao) = 'object'),
  ADD COLUMN IF NOT EXISTS juros_padrao numeric(6,2) CHECK (juros_padrao > 0 AND juros_padrao <= 100),
  ADD COLUMN IF NOT EXISTS multa_padrao numeric(6,2) CHECK (multa_padrao > 0 AND multa_padrao <= 100),
  -- Onde a cobrança existe no Asaas: teste e produção não se misturam
  ADD COLUMN IF NOT EXISTS ambiente text CHECK (ambiente IN ('sandbox','producao'));

ALTER TABLE public.cobrancas_boletos
  ADD COLUMN IF NOT EXISTS external_reference text,
  ADD COLUMN IF NOT EXISTS asaas_installment_id text,
  ADD COLUMN IF NOT EXISTS parcela_atual integer CHECK (parcela_atual > 0),
  ADD COLUMN IF NOT EXISTS total_parcelas integer CHECK (total_parcelas BETWEEN 2 AND 180),
  ADD COLUMN IF NOT EXISTS original_value numeric(12,2),
  ADD COLUMN IF NOT EXISTS interest_value numeric(12,2),
  -- Endereço do carnê na API do Asaas: só abre com a chave, por isso o painel baixa pela função do servidor
  ADD COLUMN IF NOT EXISTS payment_book_url text,
  ADD COLUMN IF NOT EXISTS bar_code text,
  ADD COLUMN IF NOT EXISTS nosso_numero text,
  ADD COLUMN IF NOT EXISTS discount_config jsonb,
  ADD COLUMN IF NOT EXISTS interest_config jsonb,
  ADD COLUMN IF NOT EXISTS fine_config jsonb,
  ADD COLUMN IF NOT EXISTS ambiente text CHECK (ambiente IN ('sandbox','producao'));

UPDATE public.cobrancas_boletos SET external_reference = 'AGRO-COOP-' || id WHERE external_reference IS NULL;
ALTER TABLE public.cobrancas_boletos ALTER COLUMN external_reference SET NOT NULL;
-- A linha é gravada antes da chamada ao Asaas; sem código do Asaas = emissão ainda não confirmada
ALTER TABLE public.cobrancas_boletos ALTER COLUMN asaas_payment_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_boletos_external_reference ON public.cobrancas_boletos (external_reference);
CREATE INDEX IF NOT EXISTS idx_boletos_parcelamento ON public.cobrancas_boletos (asaas_installment_id) WHERE asaas_installment_id IS NOT NULL;

-- Cliente de cada cooperativa em cada ambiente do Asaas. Só as funções do servidor usam.
CREATE TABLE IF NOT EXISTS public.asaas_clientes (
  cooperativa_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ambiente text NOT NULL CHECK (ambiente IN ('sandbox','producao')),
  asaas_customer_id text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cooperativa_id, ambiente)
);
ALTER TABLE public.asaas_clientes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.asaas_clientes FROM anon, authenticated;
GRANT ALL ON public.asaas_clientes TO service_role;

-- O plano só fica ATIVO com pagamento confirmado de um boleto dele (ou se o valor combinado for zero).
CREATE OR REPLACE FUNCTION public.recalcular_assinatura(_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE cooperativa_assinaturas a SET
    status = CASE
      WHEN EXISTS (SELECT 1 FROM cobrancas_boletos b WHERE b.assinatura_id = a.id AND b.status = 'OVERDUE') THEN 'INADIMPLENTE'
      WHEN a.valor_acordado = 0 OR EXISTS (SELECT 1 FROM cobrancas_boletos b WHERE b.assinatura_id = a.id AND b.status IN ('RECEIVED','CONFIRMED')) THEN 'ATIVA'
      ELSE 'PENDENTE' END,
    proxima_cobranca = CASE WHEN a.asaas_subscription_id IS NULL THEN a.proxima_cobranca ELSE coalesce(
      (SELECT min(b.data_vencimento) FROM cobrancas_boletos b WHERE b.assinatura_id = a.id AND b.status = 'PENDING' AND b.asaas_payment_id IS NOT NULL),
      a.proxima_cobranca) END
  WHERE a.id = _id AND a.status <> 'CANCELADA'
$$;

-- Plano nunca usado pode ser excluído; os usados ficam protegidos pela referência das assinaturas
GRANT DELETE ON public.planos TO authenticated;
DROP POLICY IF EXISTS "Gestor do sistema exclui" ON public.planos;
CREATE POLICY "Gestor do sistema exclui" ON public.planos FOR DELETE TO authenticated USING (public.is_system_manager());
