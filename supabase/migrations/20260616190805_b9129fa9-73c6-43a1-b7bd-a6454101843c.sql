CREATE TYPE public.cooperative_document_type AS ENUM (
  'certidao_federal','certidao_estadual','certidao_municipal',
  'certidao_trabalhista','certidao_fgts','alvara_funcionamento',
  'licenca_operacao','licenca_sanitaria','licenca_ambiental',
  'dedetizacao','laudo_bombeiros','avcb','outro'
);

CREATE TABLE public.cooperative_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_type public.cooperative_document_type NOT NULL,
  custom_type_label text,
  name text NOT NULL,
  document_number text,
  issuer text,
  issue_date date,
  expiry_date date,
  file_path text,
  file_name text,
  notes text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cooperative_documents TO authenticated;
GRANT ALL ON public.cooperative_documents TO service_role;

ALTER TABLE public.cooperative_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view cooperative_documents"
  ON public.cooperative_documents FOR SELECT TO authenticated
  USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org managers can insert cooperative_documents"
  ON public.cooperative_documents FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(organization_id, 'manager'));

CREATE POLICY "Org managers can update cooperative_documents"
  ON public.cooperative_documents FOR UPDATE TO authenticated
  USING (public.has_org_role(organization_id, 'manager'));

CREATE POLICY "Org admins can delete cooperative_documents"
  ON public.cooperative_documents FOR DELETE TO authenticated
  USING (public.has_org_role(organization_id, 'admin'));

CREATE TRIGGER set_coop_docs_updated_at
  BEFORE UPDATE ON public.cooperative_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX cooperative_documents_org_expiry_idx
  ON public.cooperative_documents(organization_id, expiry_date);

-- Storage policies for the cooperative-documents bucket (created via storage tool)
CREATE POLICY "Org members can read cooperative-documents files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'cooperative-documents'
    AND public.user_has_org_access((storage.foldername(name))[1]::uuid)
  );

CREATE POLICY "Org managers can upload cooperative-documents files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'cooperative-documents'
    AND public.has_org_role((storage.foldername(name))[1]::uuid, 'manager')
  );

CREATE POLICY "Org managers can update cooperative-documents files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'cooperative-documents'
    AND public.has_org_role((storage.foldername(name))[1]::uuid, 'manager')
  );

CREATE POLICY "Org admins can delete cooperative-documents files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'cooperative-documents'
    AND public.has_org_role((storage.foldername(name))[1]::uuid, 'admin')
  );