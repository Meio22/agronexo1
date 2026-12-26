
-- 1) Branding columns
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS app_display_name text,
  ADD COLUMN IF NOT EXISTS app_primary_color text,
  ADD COLUMN IF NOT EXISTS app_welcome_message text;

-- 2) Slug format + case-insensitive uniqueness
CREATE OR REPLACE FUNCTION public.validate_organization_slug()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.slug IS NOT NULL THEN
    NEW.slug := lower(trim(NEW.slug));
    IF NEW.slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' THEN
      RAISE EXCEPTION 'Slug inválido: use 3-40 caracteres, apenas letras minúsculas, números e hífens (não pode começar/terminar com hífen).';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_organization_slug_trg ON public.organizations;
CREATE TRIGGER validate_organization_slug_trg
  BEFORE INSERT OR UPDATE OF slug ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.validate_organization_slug();

CREATE UNIQUE INDEX IF NOT EXISTS organizations_slug_lower_unique
  ON public.organizations (lower(slug));

-- 3) Allow admins (not just owners) to update their own organization
DROP POLICY IF EXISTS "Owners can update their organization" ON public.organizations;
CREATE POLICY "Owners and admins can update their organization"
  ON public.organizations
  FOR UPDATE
  USING (public.has_org_role(id, 'admin'::org_role))
  WITH CHECK (public.has_org_role(id, 'admin'::org_role));

-- 4) Protect slug + is_active from being changed by non-system-managers
CREATE OR REPLACE FUNCTION public.protect_organization_critical_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_system_manager() THEN
    RETURN NEW;
  END IF;
  IF NEW.slug IS DISTINCT FROM OLD.slug THEN
    RAISE EXCEPTION 'Apenas o Gestor do Sistema pode alterar o slug da organização.';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Apenas o Gestor do Sistema pode alterar o status da organização.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_organization_critical_fields_trg ON public.organizations;
CREATE TRIGGER protect_organization_critical_fields_trg
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.protect_organization_critical_fields();
