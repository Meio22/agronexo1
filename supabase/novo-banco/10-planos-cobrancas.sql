-- Planos das cooperativas, assinaturas e boletos (Asaas). Pode ser rodado de novo sem perder dados.
-- Só o gestor do sistema enxerga. Assinaturas e boletos são gravados apenas pelas funções do servidor, para não divergirem do Asaas.

CREATE TABLE IF NOT EXISTS public.planos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 2 AND 80),
  descricao text,
  valor numeric(12,2) NOT NULL CHECK (valor >= 0),
  ciclo text NOT NULL DEFAULT 'MONTHLY' CHECK (ciclo IN ('MONTHLY','QUARTERLY','SEMIANNUALLY','YEARLY')),
  limite_usuarios integer CHECK (limite_usuarios > 0),
  limite_produtores integer CHECK (limite_produtores > 0),
  recursos jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(recursos) = 'array'),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cooperativa_assinaturas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperativa_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  plano_id uuid NOT NULL REFERENCES public.planos(id) ON DELETE RESTRICT,
  asaas_customer_id text,
  asaas_subscription_id text UNIQUE,
  email_financeiro text NOT NULL,
  valor_acordado numeric(12,2) NOT NULL CHECK (valor_acordado >= 0),
  -- Editável por cooperativa, sem mudar o plano
  ciclo text NOT NULL CHECK (ciclo IN ('MONTHLY','QUARTERLY','SEMIANNUALLY','YEARLY')),
  -- Até 28 para existir em todos os meses
  dia_vencimento integer NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 28),
  status text NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('ATIVA','PENDENTE','INADIMPLENTE','CANCELADA')),
  proxima_cobranca date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Uma assinatura em vigor por cooperativa; as canceladas ficam no histórico
CREATE UNIQUE INDEX IF NOT EXISTS uq_assinatura_em_vigor ON public.cooperativa_assinaturas (cooperativa_id) WHERE status <> 'CANCELADA';

CREATE TABLE IF NOT EXISTS public.cobrancas_boletos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperativa_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  assinatura_id uuid REFERENCES public.cooperativa_assinaturas(id) ON DELETE RESTRICT,
  asaas_payment_id text NOT NULL UNIQUE,
  descricao text,
  valor numeric(12,2) NOT NULL,
  data_vencimento date NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RECEIVED','CONFIRMED','OVERDUE','REFUNDED','CANCELLED')),
  boleto_url text,
  invoice_url text,
  linha_digitavel text,
  email_destino text,
  email_enviado_em timestamptz,
  email_erro text,
  pago_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_boletos_cooperativa ON public.cobrancas_boletos (cooperativa_id, data_vencimento DESC);
CREATE INDEX IF NOT EXISTS idx_boletos_assinatura ON public.cobrancas_boletos (assinatura_id);
CREATE INDEX IF NOT EXISTS idx_assinaturas_plano ON public.cooperativa_assinaturas (plano_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['planos','cooperativa_assinaturas','cobrancas_boletos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('DROP POLICY IF EXISTS "Gestor do sistema consulta" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Gestor do sistema consulta" ON public.%I FOR SELECT TO authenticated USING (public.is_system_manager())', t);
    EXECUTE format('DROP TRIGGER IF EXISTS atualiza_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER atualiza_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', t);
  END LOOP;
END $$;
GRANT INSERT, UPDATE ON public.planos TO authenticated;
DROP POLICY IF EXISTS "Gestor do sistema cria" ON public.planos;
CREATE POLICY "Gestor do sistema cria" ON public.planos FOR INSERT TO authenticated WITH CHECK (public.is_system_manager());
DROP POLICY IF EXISTS "Gestor do sistema altera" ON public.planos;
CREATE POLICY "Gestor do sistema altera" ON public.planos FOR UPDATE TO authenticated USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());

-- Status e próxima cobrança da assinatura saem sempre dos boletos dela, para não depender da ordem em que os avisos chegam.
CREATE OR REPLACE FUNCTION public.recalcular_assinatura(_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE cooperativa_assinaturas a SET
    status = CASE
      WHEN EXISTS (SELECT 1 FROM cobrancas_boletos b WHERE b.assinatura_id = a.id AND b.status = 'OVERDUE') THEN 'INADIMPLENTE'
      WHEN a.asaas_subscription_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM cobrancas_boletos b WHERE b.assinatura_id = a.id AND b.status IN ('RECEIVED','CONFIRMED')) THEN 'PENDENTE'
      ELSE 'ATIVA' END,
    proxima_cobranca = CASE WHEN a.asaas_subscription_id IS NULL THEN a.proxima_cobranca ELSE coalesce(
      (SELECT min(b.data_vencimento) FROM cobrancas_boletos b WHERE b.assinatura_id = a.id AND b.status = 'PENDING'),
      a.proxima_cobranca) END
  WHERE a.id = _id AND a.status <> 'CANCELADA'
$$;
REVOKE ALL ON FUNCTION public.recalcular_assinatura(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalcular_assinatura(uuid) TO service_role;
