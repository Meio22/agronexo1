
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- ============================================================
-- member_notifications
-- ============================================================
CREATE TABLE public.member_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  type text NOT NULL DEFAULT 'manual' CHECK (type IN ('campaign','production','document','contract','manual','system')),
  link text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_mn_member_created ON public.member_notifications(member_id, created_at DESC);
CREATE INDEX idx_mn_member_unread ON public.member_notifications(member_id) WHERE read_at IS NULL;
CREATE INDEX idx_mn_org ON public.member_notifications(organization_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_notifications TO authenticated;
GRANT ALL ON public.member_notifications TO service_role;

ALTER TABLE public.member_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org view member_notifications" ON public.member_notifications
  FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
CREATE POLICY "Org insert member_notifications" ON public.member_notifications
  FOR INSERT TO authenticated WITH CHECK (public.user_has_org_access(organization_id));
CREATE POLICY "Org update member_notifications" ON public.member_notifications
  FOR UPDATE TO authenticated USING (public.user_has_org_access(organization_id));
CREATE POLICY "Org delete member_notifications" ON public.member_notifications
  FOR DELETE TO authenticated USING (public.user_has_org_access(organization_id));

-- ============================================================
-- member_push_tokens
-- ============================================================
CREATE TABLE public.member_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  user_agent text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_mpt_member ON public.member_push_tokens(member_id);
CREATE INDEX idx_mpt_org ON public.member_push_tokens(organization_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_push_tokens TO authenticated;
GRANT ALL ON public.member_push_tokens TO service_role;

ALTER TABLE public.member_push_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org view push tokens" ON public.member_push_tokens
  FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
CREATE POLICY "Org manage push tokens" ON public.member_push_tokens
  FOR ALL TO authenticated USING (public.user_has_org_access(organization_id))
  WITH CHECK (public.user_has_org_access(organization_id));

-- ============================================================
-- notification_campaigns
-- ============================================================
CREATE TABLE public.notification_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  link text,
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all','community','members')),
  audience_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  sent_count integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_nc_org ON public.notification_campaigns(organization_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_campaigns TO authenticated;
GRANT ALL ON public.notification_campaigns TO service_role;

ALTER TABLE public.notification_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org view notification_campaigns" ON public.notification_campaigns
  FOR SELECT TO authenticated USING (public.user_has_org_access(organization_id));
CREATE POLICY "Org insert notification_campaigns" ON public.notification_campaigns
  FOR INSERT TO authenticated WITH CHECK (public.user_has_org_access(organization_id));
CREATE POLICY "Org update notification_campaigns" ON public.notification_campaigns
  FOR UPDATE TO authenticated USING (public.user_has_org_access(organization_id));
CREATE POLICY "Org delete notification_campaigns" ON public.notification_campaigns
  FOR DELETE TO authenticated USING (public.user_has_org_access(organization_id));

-- ============================================================
-- HELPER: chama edge function send-push
-- ============================================================
CREATE OR REPLACE FUNCTION public.trigger_send_push(
  p_member_ids uuid[],
  p_organization_id uuid,
  p_title text,
  p_body text,
  p_type text,
  p_link text DEFAULT NULL,
  p_data jsonb DEFAULT '{}'::jsonb
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://atjdbiqogvzyqzfyiezm.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret', COALESCE(current_setting('app.push_internal_secret', true), 'unset')
    ),
    body := jsonb_build_object(
      'system', true,
      'member_ids', p_member_ids,
      'organization_id', p_organization_id,
      'title', p_title,
      'body', p_body,
      'type', p_type,
      'link', p_link,
      'data', p_data
    )
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'trigger_send_push falhou: %', SQLERRM;
END;
$$;

-- ============================================================
-- TRIGGER: purchase_campaigns -> aberta
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_purchase_campaign_open()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ids uuid[];
BEGIN
  IF NEW.status = 'aberta' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'aberta') THEN
    SELECT array_agg(id) INTO v_ids FROM public.members
    WHERE organization_id = NEW.organization_id AND status = 'active';
    IF v_ids IS NOT NULL THEN
      PERFORM public.trigger_send_push(
        v_ids, NEW.organization_id,
        'Nova compra coletiva: ' || NEW.name,
        COALESCE(NEW.description, 'Nova campanha aberta para adesão. Confira no app!'),
        'campaign', '/app/compras',
        jsonb_build_object('campaign_id', NEW.id)
      );
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_purchase_campaign_open
AFTER INSERT OR UPDATE OF status ON public.purchase_campaigns
FOR EACH ROW EXECUTE FUNCTION public.notify_purchase_campaign_open();

-- ============================================================
-- TRIGGER: route_productions -> validated
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_route_production_validated()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_member_id uuid;
  v_org_id uuid;
  v_product text;
BEGIN
  IF NEW.validation_status = 'validated' AND (OLD.validation_status IS NULL OR OLD.validation_status <> 'validated') THEN
    SELECT mp.member_id, mp.organization_id, mp.product_type
    INTO v_member_id, v_org_id, v_product
    FROM public.member_production mp
    WHERE mp.id = NEW.production_id;

    IF v_member_id IS NOT NULL THEN
      PERFORM public.trigger_send_push(
        ARRAY[v_member_id], v_org_id,
        'Produção validada',
        'Sua produção de ' || COALESCE(v_product,'') || ' foi validada pela cooperativa.',
        'production', '/app/producoes',
        jsonb_build_object('route_production_id', NEW.id, 'production_id', NEW.production_id)
      );
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_route_production_validated
AFTER UPDATE OF validation_status ON public.route_productions
FOR EACH ROW EXECUTE FUNCTION public.notify_route_production_validated();

-- ============================================================
-- TRIGGER: cooperative_documents -> novo
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_cooperative_document_inserted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ids uuid[];
BEGIN
  SELECT array_agg(id) INTO v_ids FROM public.members
  WHERE organization_id = NEW.organization_id AND status = 'active';
  IF v_ids IS NOT NULL THEN
    PERFORM public.trigger_send_push(
      v_ids, NEW.organization_id,
      'Novo documento da cooperativa',
      COALESCE(NEW.title, 'Um novo documento foi publicado.'),
      'document', '/app/documentos',
      jsonb_build_object('document_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_cooperative_document_inserted
AFTER INSERT ON public.cooperative_documents
FOR EACH ROW EXECUTE FUNCTION public.notify_cooperative_document_inserted();

-- ============================================================
-- TRIGGER: contract_product_members -> vínculo
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_contract_product_member_linked()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org_id uuid;
  v_contract_id uuid;
  v_product text;
BEGIN
  SELECT c.organization_id, cp.contract_id, cp.product_type
  INTO v_org_id, v_contract_id, v_product
  FROM public.contract_products cp
  JOIN public.contracts c ON c.id = cp.contract_id
  WHERE cp.id = NEW.contract_product_id;

  IF v_org_id IS NOT NULL THEN
    PERFORM public.trigger_send_push(
      ARRAY[NEW.member_id], v_org_id,
      'Você foi vinculado a um contrato',
      'Você foi incluído no contrato para fornecer ' || COALESCE(v_product,'um produto') || '.',
      'contract', '/app/contratos',
      jsonb_build_object('contract_id', v_contract_id, 'contract_product_id', NEW.contract_product_id)
    );
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_contract_product_member_linked
AFTER INSERT ON public.contract_product_members
FOR EACH ROW EXECUTE FUNCTION public.notify_contract_product_member_linked();
