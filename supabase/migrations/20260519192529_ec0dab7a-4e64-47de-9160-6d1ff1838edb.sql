ALTER TABLE public.member_documents
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS notes text;

ALTER TABLE public.member_documents
  DROP CONSTRAINT IF EXISTS member_documents_status_check;

ALTER TABLE public.member_documents
  ADD CONSTRAINT member_documents_status_check
  CHECK (status IN ('pendente','enviado','aprovado'));