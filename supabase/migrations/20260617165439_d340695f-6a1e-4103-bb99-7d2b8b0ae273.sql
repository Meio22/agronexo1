
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS slug TEXT;

UPDATE public.organizations
SET slug = trim(both '-' from lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g')))
WHERE slug IS NULL OR slug = '';

DO $$
DECLARE
  r RECORD;
  base TEXT;
  candidate TEXT;
  n INT;
BEGIN
  FOR r IN SELECT id, slug FROM public.organizations ORDER BY created_at LOOP
    base := r.slug;
    IF base IS NULL OR length(base) < 3 THEN
      base := 'coop-' || substr(r.id::text, 1, 6);
    END IF;
    candidate := base;
    n := 1;
    WHILE EXISTS (SELECT 1 FROM public.organizations WHERE slug = candidate AND id <> r.id) LOOP
      n := n + 1;
      candidate := base || '-' || n;
    END LOOP;
    UPDATE public.organizations SET slug = candidate WHERE id = r.id;
  END LOOP;
END $$;

ALTER TABLE public.organizations ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS organizations_slug_unique ON public.organizations (slug);

ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_slug_format
  CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$');

ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_slug_not_reserved
  CHECK (slug NOT IN ('www','app','admin','api','pnae','gestor','auth','login','public','static','assets','mail','email','dev','staging','preview','cdn','support'));
