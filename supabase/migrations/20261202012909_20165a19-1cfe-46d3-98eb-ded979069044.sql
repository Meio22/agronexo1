CREATE OR REPLACE FUNCTION public.get_my_client_stock(_contract_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid:=COALESCE(_contract_id,get_user_contract(auth.uid())); org uuid; result jsonb;
BEGIN
 SELECT organization_id INTO org FROM contracts WHERE id=c;
 IF c IS NULL OR org IS NULL OR (c IS DISTINCT FROM get_user_contract(auth.uid()) AND NOT COALESCE(user_has_org_access(org),false)) THEN RAISE EXCEPTION 'Sem acesso ao contrato'; END IF;
 PERFORM sync_client_stock(c);
 SELECT jsonb_build_object(
 'products',(SELECT COALESCE(jsonb_agg(to_jsonb(p)),'[]') FROM (SELECT cp.*,COALESCE((SELECT SUM(CASE WHEN m.kind='saida' THEN -m.quantity ELSE m.quantity END) FROM client_stock_movements m WHERE m.contract_product_id=cp.id AND m.contract_id=c),0) balance FROM contract_products cp WHERE cp.contract_id=c) p),
 'movements',(SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.created_at DESC),'[]') FROM client_stock_movements m WHERE m.contract_id=c),
 'settings',(SELECT COALESCE(jsonb_agg(to_jsonb(s)),'[]') FROM client_stock_settings s WHERE s.contract_id=c),
 'menus',(SELECT COALESCE(jsonb_agg(to_jsonb(m)||jsonb_build_object('items',(SELECT COALESCE(jsonb_agg(to_jsonb(i)),'[]') FROM client_menu_items i WHERE i.menu_id=m.id)) ORDER BY m.menu_date),'[]') FROM client_menus m WHERE m.contract_id=c)
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_my_client_stock(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_client_stock(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_client_stock(_contract uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO client_stock_movements(contract_id,contract_product_id,kind,origin,quantity,ref_key,movement_date,expires_on,confirmed_received)
 SELECT cp.contract_id,l.contract_product_id,'entrada','entrega',l.linked_quantity,'link:'||l.id,
 (l.delivered_at AT TIME ZONE 'America/Sao_Paulo')::date,
 CASE WHEN s.shelf_life_days IS NOT NULL THEN (l.delivered_at AT TIME ZONE 'America/Sao_Paulo')::date+s.shelf_life_days END,false
 FROM production_contract_links l JOIN contract_products cp ON cp.id=l.contract_product_id
 LEFT JOIN client_stock_settings s ON s.contract_product_id=cp.id AND s.contract_id=cp.contract_id
 WHERE cp.contract_id=_contract AND l.delivered_at IS NOT NULL AND l.linked_quantity>0
 AND NOT EXISTS(SELECT 1 FROM client_delivery_requests r JOIN client_delivery_request_items i ON i.request_id=r.id JOIN client_stock_movements sm ON sm.ref_key='request-item:'||i.id AND sm.contract_id=r.contract_id WHERE r.contract_id=_contract AND r.delivery_route_out_id=l.delivery_route_out_id AND i.contract_product_id=l.contract_product_id)
 ORDER BY cp.id ON CONFLICT DO NOTHING;
 INSERT INTO client_stock_movements(contract_id,contract_product_id,kind,origin,quantity,ref_key,movement_date,expires_on,confirmed_received)
 SELECT r.contract_id,i.contract_product_id,'entrada','entrega',i.quantity,'request-item:'||i.id,
 (r.updated_at AT TIME ZONE 'America/Sao_Paulo')::date,
 CASE WHEN s.shelf_life_days IS NOT NULL THEN (r.updated_at AT TIME ZONE 'America/Sao_Paulo')::date+s.shelf_life_days END,false
 FROM client_delivery_requests r JOIN client_delivery_request_items i ON i.request_id=r.id
 LEFT JOIN client_stock_settings s ON s.contract_product_id=i.contract_product_id AND s.contract_id=r.contract_id
 WHERE r.contract_id=_contract AND r.status='delivered' AND i.quantity>0
 AND NOT EXISTS(SELECT 1 FROM production_contract_links l JOIN contract_products cp ON cp.id=l.contract_product_id WHERE cp.contract_id=r.contract_id AND l.delivered_at IS NOT NULL AND l.delivery_route_out_id=r.delivery_route_out_id AND l.contract_product_id=i.contract_product_id)
 ORDER BY i.contract_product_id ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.sync_client_stock(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_client_stock(uuid) TO service_role;
DROP TRIGGER client_stock_alert ON public.client_stock_movements;
DROP TRIGGER client_settings_alert ON public.client_stock_settings;
DROP TRIGGER client_menu_alert ON public.client_menu_items;
CREATE CONSTRAINT TRIGGER client_stock_alert AFTER INSERT OR UPDATE ON public.client_stock_movements DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();
CREATE CONSTRAINT TRIGGER client_settings_alert AFTER INSERT OR UPDATE ON public.client_stock_settings DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();
CREATE CONSTRAINT TRIGGER client_menu_alert AFTER INSERT OR UPDATE OR DELETE ON public.client_menu_items DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();
CREATE CONSTRAINT TRIGGER client_menu_status_alert AFTER UPDATE ON public.client_menus DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.client_alert_change();
DROP POLICY "own push tokens" ON public.client_push_tokens;
CREATE POLICY "own active client push tokens" ON public.client_push_tokens FOR SELECT TO authenticated USING(user_id=auth.uid() AND contract_id=public.get_user_contract(auth.uid()));