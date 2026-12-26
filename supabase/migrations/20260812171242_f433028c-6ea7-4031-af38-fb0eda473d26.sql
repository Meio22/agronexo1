CREATE TABLE IF NOT EXISTS public.member_profile_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pendente',
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_profile_updates TO authenticated;
GRANT ALL ON public.member_profile_updates TO service_role;

ALTER TABLE public.member_profile_updates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org users can view profile updates"
ON public.member_profile_updates FOR SELECT TO authenticated
USING (public.user_has_org_access(organization_id));

CREATE POLICY "Org users can review profile updates"
ON public.member_profile_updates FOR UPDATE TO authenticated
USING (public.user_has_org_access(organization_id))
WITH CHECK (public.user_has_org_access(organization_id));

CREATE POLICY "Org users can delete profile updates"
ON public.member_profile_updates FOR DELETE TO authenticated
USING (public.user_has_org_access(organization_id));

CREATE TRIGGER update_member_profile_updates_updated_at
BEFORE UPDATE ON public.member_profile_updates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_member_profile_updates_org_status
ON public.member_profile_updates (organization_id, status);

ALTER TABLE public.member_documents
ADD COLUMN IF NOT EXISTS uploaded_by_member boolean NOT NULL DEFAULT false;