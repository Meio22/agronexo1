CREATE TABLE public.nfe_destinatarios (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  documento_tipo TEXT NOT NULL DEFAULT 'cnpj',
  documento TEXT,
  ie TEXT,
  indicador_ie TEXT DEFAULT '9',
  telefone TEXT,
  email TEXT,
  logradouro TEXT,
  numero TEXT,
  complemento TEXT,
  bairro TEXT,
  municipio TEXT,
  codigo_municipio TEXT,
  uf TEXT,
  cep TEXT,
  observacoes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX nfe_destinatarios_org_doc_idx
  ON public.nfe_destinatarios (organization_id, documento)
  WHERE documento IS NOT NULL AND documento <> '';

CREATE INDEX nfe_destinatarios_org_nome_idx ON public.nfe_destinatarios (organization_id, nome);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nfe_destinatarios TO authenticated;
GRANT ALL ON public.nfe_destinatarios TO service_role;

ALTER TABLE public.nfe_destinatarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view destinatarios"
ON public.nfe_destinatarios FOR SELECT TO authenticated
USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can insert destinatarios"
ON public.nfe_destinatarios FOR INSERT TO authenticated
WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can update destinatarios"
ON public.nfe_destinatarios FOR UPDATE TO authenticated
USING (public.user_has_org_access(organization_id))
WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org members can delete destinatarios"
ON public.nfe_destinatarios FOR DELETE TO authenticated
USING (public.user_has_org_access(organization_id));

CREATE TRIGGER update_nfe_destinatarios_updated_at
BEFORE UPDATE ON public.nfe_destinatarios
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();