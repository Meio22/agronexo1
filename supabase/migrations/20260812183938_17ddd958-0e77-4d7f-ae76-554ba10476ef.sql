CREATE TYPE public.nfe_status AS ENUM ('rascunho', 'enviada', 'autorizada', 'rejeitada', 'cancelada', 'denegada');
CREATE TYPE public.nfe_source_type AS ENUM ('venda_avulsa', 'pedido_catalogo', 'pedido_whatsapp', 'contrato_pnae', 'contrato_paa');
CREATE TYPE public.nfe_operation_type AS ENUM ('saida', 'entrada');
CREATE TYPE public.nfe_purpose AS ENUM ('normal', 'complementar', 'ajuste', 'devolucao');

CREATE TABLE public.organization_nfe_configs (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  cnpj text NOT NULL,
  ie text,
  razao_social text NOT NULL,
  nome_fantasia text,
  endereco text,
  numero text,
  bairro text,
  municipio text,
  uf text,
  cep text,
  certificado_base64 text,
  certificado_senha text,
  ambiente text NOT NULL DEFAULT 'homologacao',
  provider text NOT NULL DEFAULT 'focus_nfe',
  provider_config jsonb DEFAULT '{}',
  serie text NOT NULL DEFAULT '1',
  ultima_nfe_numero integer DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_nfe_configs TO authenticated;
GRANT ALL ON public.organization_nfe_configs TO service_role;

ALTER TABLE public.organization_nfe_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários da organização podem ler configuração NFe"
  ON public.organization_nfe_configs
  FOR SELECT
  TO authenticated
  USING (public.user_has_org_access(organization_id));

CREATE POLICY "Apenas admins da organização podem gerenciar configuração NFe"
  ON public.organization_nfe_configs
  FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, 'manager'))
  WITH CHECK (public.has_org_role(organization_id, 'manager'));

CREATE TABLE public.nfe_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  status public.nfe_status NOT NULL DEFAULT 'rascunho',
  numero integer,
  serie text NOT NULL DEFAULT '1',
  chave_acesso text,
  protocolo text,
  natureza_operacao text NOT NULL DEFAULT 'Venda de produtos',
  data_emissao timestamp with time zone NOT NULL DEFAULT now(),
  data_saida timestamp with time zone,
  tipo_operacao public.nfe_operation_type NOT NULL DEFAULT 'saida',
  finalidade public.nfe_purpose NOT NULL DEFAULT 'normal',
  destinatario jsonb NOT NULL DEFAULT '{}',
  total_value numeric(12,2) NOT NULL DEFAULT 0,
  icms_total numeric(12,2) DEFAULT 0,
  pis_total numeric(12,2) DEFAULT 0,
  cofins_total numeric(12,2) DEFAULT 0,
  ipi_total numeric(12,2) DEFAULT 0,
  provider text NOT NULL DEFAULT 'focus_nfe',
  provider_request_id text,
  provider_response jsonb DEFAULT '{}',
  source_type public.nfe_source_type,
  source_id uuid,
  xml_url text,
  danfe_url text,
  cancellation_reason text,
  cancelamento_protocolo text,
  observacoes_fiscais text,
  created_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nfe_documents TO authenticated;
GRANT ALL ON public.nfe_documents TO service_role;

ALTER TABLE public.nfe_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários da organização podem ler NFe"
  ON public.nfe_documents
  FOR SELECT
  TO authenticated
  USING (public.user_has_org_access(organization_id));

CREATE POLICY "Apenas admins e managers podem criar/editar NFe"
  ON public.nfe_documents
  FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, 'manager'))
  WITH CHECK (public.has_org_role(organization_id, 'manager'));

CREATE TABLE public.nfe_document_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nfe_document_id uuid NOT NULL REFERENCES public.nfe_documents(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  store_product_id uuid REFERENCES public.store_products(id) ON DELETE SET NULL,
  codigo text NOT NULL,
  descricao text NOT NULL,
  ncm text NOT NULL DEFAULT '99999999',
  cfop text NOT NULL DEFAULT '5102',
  unidade text NOT NULL DEFAULT 'UN',
  quantidade numeric(12,3) NOT NULL DEFAULT 1,
  valor_unitario numeric(12,2) NOT NULL DEFAULT 0,
  valor_total numeric(12,2) NOT NULL DEFAULT 0,
  impostos jsonb NOT NULL DEFAULT '{}',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nfe_document_items TO authenticated;
GRANT ALL ON public.nfe_document_items TO service_role;

ALTER TABLE public.nfe_document_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários da organização podem ler itens de NFe"
  ON public.nfe_document_items
  FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.nfe_documents d
    WHERE d.id = nfe_document_items.nfe_document_id
    AND public.user_has_org_access(d.organization_id)
  ));

CREATE POLICY "Apenas admins e managers podem gerenciar itens de NFe"
  ON public.nfe_document_items
  FOR ALL
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.nfe_documents d
    WHERE d.id = nfe_document_items.nfe_document_id
    AND public.has_org_role(d.organization_id, 'manager')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.nfe_documents d
    WHERE d.id = nfe_document_items.nfe_document_id
    AND public.has_org_role(d.organization_id, 'manager')
  ));

CREATE TABLE public.nfe_webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider text NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  processed_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.nfe_webhook_logs TO authenticated;
GRANT ALL ON public.nfe_webhook_logs TO service_role;

ALTER TABLE public.nfe_webhook_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Apenas admins e managers podem ler logs de webhook NFe"
  ON public.nfe_webhook_logs
  FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, 'manager'));

CREATE POLICY "Edge Functions podem inserir logs de webhook NFe"
  ON public.nfe_webhook_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_org_role(organization_id, 'manager'));

CREATE TRIGGER update_organization_nfe_configs_updated_at
  BEFORE UPDATE ON public.organization_nfe_configs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_nfe_documents_updated_at
  BEFORE UPDATE ON public.nfe_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_nfe_document_items_updated_at
  BEFORE UPDATE ON public.nfe_document_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_nfe_documents_organization_id ON public.nfe_documents(organization_id);
CREATE INDEX idx_nfe_documents_status ON public.nfe_documents(status);
CREATE INDEX idx_nfe_documents_created_at ON public.nfe_documents(created_at);
CREATE INDEX idx_nfe_document_items_document_id ON public.nfe_document_items(nfe_document_id);
CREATE INDEX idx_nfe_webhook_logs_organization_id ON public.nfe_webhook_logs(organization_id);