ALTER TABLE public.client_notifications ADD COLUMN push_sent_at timestamptz;
REVOKE INSERT,UPDATE,DELETE ON public.client_push_tokens FROM authenticated;
CREATE INDEX ON public.client_notifications(contract_id,created_at DESC);

CREATE OR REPLACE FUNCTION public.generate_client_alerts(_contract uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p record; bal numeric; minq numeric; planned numeric; avgq numeric; coverage numeric; exp date; today date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; org uuid; debit numeric;
BEGIN
 SELECT organization_id INTO org FROM contracts WHERE id=_contract AND is_active AND delivered_at IS NULL AND (start_date IS NULL OR start_date<=today) AND (end_date IS NULL OR end_date>=today);
 IF org IS NULL THEN RETURN; END IF;
 FOR p IN SELECT * FROM contract_products WHERE contract_id=_contract LOOP
 SELECT COALESCE(SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END),0),COALESCE(SUM(CASE WHEN kind='saida' OR (kind='ajuste' AND quantity<0) THEN abs(quantity) ELSE 0 END),0) INTO bal,debit FROM client_stock_movements WHERE contract_id=_contract AND contract_product_id=p.id;
 SELECT min_quantity INTO minq FROM client_stock_settings WHERE contract_id=_contract AND contract_product_id=p.id;
 SELECT COALESCE(SUM(i.qty_per_person*m.people),0) INTO planned FROM client_menu_items i JOIN client_menus m ON m.id=i.menu_id WHERE m.contract_id=_contract AND i.contract_product_id=p.id AND m.status='planejado' AND m.menu_date>=today AND m.menu_date<today+7;
 SELECT COALESCE(SUM(quantity),0)/14 INTO avgq FROM client_stock_movements WHERE contract_id=_contract AND contract_product_id=p.id AND kind='saida' AND origin<>'perda' AND movement_date BETWEEN today-13 AND today;
 coverage:=CASE WHEN planned>0 THEN floor(bal/(planned/7)) WHEN avgq>0 THEN floor(bal/avgq) ELSE NULL END;
 IF COALESCE(minq,0)>0 AND bal<minq THEN
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,_contract,'estoque','Estoque baixo: '||p.product_type,'Saldo '||bal||' '||p.unit||'; mínimo '||minq||' '||p.unit,'min:'||p.id||':'||today) ON CONFLICT DO NOTHING;
 END IF;
 IF coverage<3 THEN
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,_contract,'estoque','Cobertura curta: '||p.product_type,'Estoque para '||coverage||' dias. Consumo previsto na semana: '||planned||' '||p.unit,'coverage:'||p.id||':'||today) ON CONFLICT DO NOTHING;
 END IF;
 SELECT min(expires_on) INTO exp FROM (SELECT expires_on,sum(quantity) OVER(ORDER BY movement_date,created_at,id) running FROM client_stock_movements WHERE contract_id=_contract AND contract_product_id=p.id AND kind='entrada') lots WHERE running>debit AND expires_on IS NOT NULL;
 IF exp<=today+2 THEN
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,_contract,'validade','Validade: '||p.product_type,'Lote com saldo estimado vence em '||to_char(exp,'DD/MM/YYYY')||'. Confira a validade real.','expiry:'||p.id||':'||exp||':'||today) ON CONFLICT DO NOTHING;
 END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.generate_client_alerts(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.generate_client_alerts(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.client_alert_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid;
BEGIN
 IF TG_TABLE_NAME='client_menu_items' THEN SELECT contract_id INTO c FROM client_menus WHERE id=COALESCE(NEW.menu_id,OLD.menu_id);
 ELSE c:=COALESCE(NEW.contract_id,OLD.contract_id); END IF;
 IF c IS NOT NULL THEN PERFORM generate_client_alerts(c); END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.client_alert_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER client_stock_alert AFTER INSERT OR UPDATE ON public.client_stock_movements FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();
CREATE TRIGGER client_settings_alert AFTER INSERT OR UPDATE ON public.client_stock_settings FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();
CREATE TRIGGER client_menu_alert AFTER INSERT OR UPDATE OR DELETE ON public.client_menu_items FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();

CREATE OR REPLACE FUNCTION public.client_notify_delivery() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid; org uuid; k text; rid text;
BEGIN
 IF TG_TABLE_NAME='client_delivery_requests' THEN
 IF NEW.status NOT IN ('in_route','delivered') OR NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 c:=NEW.contract_id;k:=CASE WHEN NEW.status='delivered' THEN 'Entrega registrada' ELSE 'Entrega a caminho' END;rid:='request:'||NEW.id||':'||NEW.status;
 ELSE
 IF NEW.origin<>'entrega' THEN RETURN NEW; END IF;c:=NEW.contract_id;k:='Entrega registrada';rid:='receipt:'||NEW.ref_key;
 END IF;
 SELECT organization_id INTO org FROM contracts WHERE id=c;
 INSERT INTO client_notifications(organization_id,contract_id,kind,title,body,dedup_key) VALUES(org,c,'entrega',k,'Confira os produtos e confirme o recebimento na aba Estoque.',rid) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.client_notify_delivery() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER client_receipt_notification AFTER INSERT ON public.client_stock_movements FOR EACH ROW EXECUTE FUNCTION public.client_notify_delivery();
CREATE TRIGGER client_route_notification AFTER UPDATE OF status ON public.client_delivery_requests FOR EACH ROW EXECUTE FUNCTION public.client_notify_delivery();

CREATE OR REPLACE FUNCTION public.dispatch_client_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tok text;
BEGIN
 SELECT token INTO tok FROM radar_cron_token WHERE id=1;
 IF tok IS NOT NULL THEN
 PERFORM net.http_post(url:='https://atjdbiqogvzyqzfyiezm.supabase.co/functions/v1/client-alerts',headers:=jsonb_build_object('Content-Type','application/json','x-cron-token',tok),body:=jsonb_build_object('action','dispatch','contract_id',NEW.contract_id));
 END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_client_notification() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER dispatch_client_notification AFTER INSERT ON public.client_notifications FOR EACH ROW EXECUTE FUNCTION public.dispatch_client_notification();