ALTER TABLE public.client_stock_movements ADD COLUMN confirmed_received boolean NOT NULL DEFAULT true;
REVOKE INSERT, UPDATE, DELETE ON public.client_stock_movements, public.client_stock_settings, public.client_menus, public.client_menu_items, public.client_notifications FROM authenticated;
GRANT UPDATE(read_at) ON public.client_notifications TO authenticated;

CREATE OR REPLACE FUNCTION public.client_stock_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE bal numeric; cp_contract uuid;
BEGIN
 SELECT contract_id INTO cp_contract FROM contract_products WHERE id=NEW.contract_product_id FOR UPDATE;
 IF cp_contract IS DISTINCT FROM NEW.contract_id THEN RAISE EXCEPTION 'Produto não pertence ao contrato'; END IF;
 SELECT organization_id INTO NEW.organization_id FROM contracts WHERE id=NEW.contract_id;
 IF NEW.quantity IS NULL OR NEW.quantity::text IN ('NaN','Infinity','-Infinity') OR (NEW.kind IN ('entrada','saida') AND NEW.quantity<=0) THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;
 SELECT COALESCE(SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END),0) INTO bal FROM client_stock_movements WHERE contract_id=NEW.contract_id AND contract_product_id=NEW.contract_product_id;
 IF bal+(CASE WHEN NEW.kind='saida' THEN -NEW.quantity ELSE NEW.quantity END)<0 THEN RAISE EXCEPTION 'Estoque insuficiente: saldo %',bal; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.client_stock_guard() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.sync_client_stock(_contract uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 -- One delivery source per route: linked productions take precedence over request items.
 INSERT INTO client_stock_movements(contract_id,contract_product_id,kind,origin,quantity,ref_key,movement_date,expires_on,confirmed_received)
 SELECT cp.contract_id,l.contract_product_id,'entrada','entrega',l.linked_quantity,'link:'||l.id,
 (l.delivered_at AT TIME ZONE 'America/Sao_Paulo')::date,
 CASE WHEN s.shelf_life_days IS NOT NULL THEN (l.delivered_at AT TIME ZONE 'America/Sao_Paulo')::date+s.shelf_life_days END,false
 FROM production_contract_links l JOIN contract_products cp ON cp.id=l.contract_product_id
 LEFT JOIN client_stock_settings s ON s.contract_product_id=cp.id AND s.contract_id=cp.contract_id
 WHERE cp.contract_id=_contract AND l.delivered_at IS NOT NULL AND l.linked_quantity>0
 ORDER BY cp.id ON CONFLICT DO NOTHING;
 INSERT INTO client_stock_movements(contract_id,contract_product_id,kind,origin,quantity,ref_key,movement_date,expires_on,confirmed_received)
 SELECT r.contract_id,i.contract_product_id,'entrada','entrega',i.quantity,'request-item:'||i.id,
 (r.updated_at AT TIME ZONE 'America/Sao_Paulo')::date,
 CASE WHEN s.shelf_life_days IS NOT NULL THEN (r.updated_at AT TIME ZONE 'America/Sao_Paulo')::date+s.shelf_life_days END,false
 FROM client_delivery_requests r JOIN client_delivery_request_items i ON i.request_id=r.id
 LEFT JOIN client_stock_settings s ON s.contract_product_id=i.contract_product_id AND s.contract_id=r.contract_id
 WHERE r.contract_id=_contract AND r.status='delivered' AND i.quantity>0
 AND NOT EXISTS(SELECT 1 FROM production_contract_links l JOIN contract_products cp ON cp.id=l.contract_product_id WHERE cp.contract_id=r.contract_id AND l.delivered_at IS NOT NULL AND l.delivery_route_out_id=r.delivery_route_out_id)
 ORDER BY i.contract_product_id ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.sync_client_stock(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_client_stock(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.client_delivery_stock_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid;
BEGIN
 IF TG_TABLE_NAME='production_contract_links' THEN SELECT contract_id INTO c FROM contract_products WHERE id=NEW.contract_product_id;
 ELSE c:=NEW.contract_id; END IF;
 PERFORM sync_client_stock(c); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.client_delivery_stock_trigger() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER client_delivery_stock AFTER INSERT OR UPDATE OF delivered_at ON public.production_contract_links FOR EACH ROW WHEN(NEW.delivered_at IS NOT NULL) EXECUTE FUNCTION public.client_delivery_stock_trigger();
CREATE TRIGGER client_request_stock AFTER UPDATE OF status ON public.client_delivery_requests FOR EACH ROW WHEN(NEW.status='delivered') EXECUTE FUNCTION public.client_delivery_stock_trigger();

CREATE OR REPLACE FUNCTION public.get_my_client_stock(_contract_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid:=COALESCE(_contract_id,get_user_contract(auth.uid())); org uuid; result jsonb;
BEGIN
 SELECT organization_id INTO org FROM contracts WHERE id=c;
 IF c IS NULL OR (c IS DISTINCT FROM get_user_contract(auth.uid()) AND NOT user_has_org_access(org)) THEN RAISE EXCEPTION 'Sem acesso ao contrato'; END IF;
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

CREATE OR REPLACE FUNCTION public.manage_client_inventory(_action text,_payload jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid:=get_user_contract(auth.uid()); org uuid; p uuid; idv uuid; q numeric; m record; it jsonb; actual numeric;
BEGIN
 IF c IS NULL THEN RAISE EXCEPTION 'Contrato fora de vigência'; END IF;
 SELECT organization_id INTO org FROM contracts WHERE id=c;
 PERFORM 1 FROM contracts WHERE id=c FOR UPDATE;
 IF _action IN ('movement','settings') THEN
 p:=(_payload->>'product_id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM contract_products WHERE id=p AND contract_id=c) THEN RAISE EXCEPTION 'Produto fora do contrato'; END IF;
 END IF;
 IF _action='movement' THEN
 q:=(_payload->>'quantity')::numeric;
 IF _payload->>'kind' NOT IN ('saida','ajuste') OR _payload->>'origin' NOT IN ('manual','perda') THEN RAISE EXCEPTION 'Movimento inválido'; END IF;
 INSERT INTO client_stock_movements(organization_id,contract_id,contract_product_id,kind,origin,quantity,notes,created_by) VALUES(org,c,p,_payload->>'kind',_payload->>'origin',q,left(_payload->>'notes',1000),auth.uid()) RETURNING id INTO idv;
 ELSIF _action='confirm' THEN
 SELECT * INTO m FROM client_stock_movements WHERE id=(_payload->>'id')::uuid AND contract_id=c AND origin='entrega' FOR UPDATE;
 IF m IS NULL THEN RAISE EXCEPTION 'Recebimento não encontrado'; END IF;
 IF m.confirmed_received THEN RETURN m.id; END IF;
 actual:=(_payload->>'quantity')::numeric;
 IF actual IS NULL OR actual<0 OR actual::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Quantidade inválida'; END IF;
 IF actual<>m.quantity THEN INSERT INTO client_stock_movements(organization_id,contract_id,contract_product_id,kind,origin,quantity,ref_key,notes,created_by) VALUES(org,c,m.contract_product_id,'ajuste','manual',actual-m.quantity,'confirm:'||m.id,'Conferência do recebimento',auth.uid()); END IF;
 UPDATE client_stock_movements SET confirmed_received=true,expires_on=NULLIF(_payload->>'expires_on','')::date WHERE id=m.id;
 idv:=m.id;
 ELSIF _action='settings' THEN
 q:=COALESCE((_payload->>'minimum')::numeric,0);
 IF q<0 OR q::text IN ('NaN','Infinity','-Infinity') OR COALESCE((_payload->>'shelf_days')::integer,1)<1 THEN RAISE EXCEPTION 'Configuração inválida'; END IF;
 INSERT INTO client_stock_settings(organization_id,contract_id,contract_product_id,min_quantity,shelf_life_days) VALUES(org,c,p,q,(_payload->>'shelf_days')::integer) ON CONFLICT(contract_id,contract_product_id) DO UPDATE SET min_quantity=EXCLUDED.min_quantity,shelf_life_days=EXCLUDED.shelf_life_days RETURNING id INTO idv;
 ELSIF _action='save_menu' THEN
 IF (_payload->>'people')::integer<1 OR (_payload->>'people')::integer>100000 THEN RAISE EXCEPTION 'Número de pessoas inválido'; END IF;
 IF jsonb_array_length(_payload->'items')<1 OR jsonb_array_length(_payload->'items')>100 THEN RAISE EXCEPTION 'Inclua produtos no cardápio'; END IF;
 idv:=NULLIF(_payload->>'id','')::uuid;
 IF idv IS NOT NULL THEN
 IF NOT EXISTS(SELECT 1 FROM client_menus WHERE id=idv AND contract_id=c AND status='planejado') THEN RAISE EXCEPTION 'Cardápio não pode ser alterado'; END IF;
 DELETE FROM client_menu_items WHERE menu_id=idv;
 UPDATE client_menus SET menu_date=(_payload->>'date')::date,meal=left(_payload->>'meal',100),people=(_payload->>'people')::integer,notes=left(_payload->>'notes',1000) WHERE id=idv;
 ELSE
 INSERT INTO client_menus(organization_id,contract_id,menu_date,meal,people,notes) VALUES(org,c,(_payload->>'date')::date,left(_payload->>'meal',100),(_payload->>'people')::integer,left(_payload->>'notes',1000)) RETURNING id INTO idv;
 END IF;
 FOR it IN SELECT * FROM jsonb_array_elements(_payload->'items') LOOP
 p:=(it->>'product_id')::uuid; q:=(it->>'qty_per_person')::numeric;
 IF NOT EXISTS(SELECT 1 FROM contract_products WHERE id=p AND contract_id=c) OR q IS NULL OR q<=0 OR q::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Item inválido'; END IF;
 INSERT INTO client_menu_items(menu_id,contract_product_id,qty_per_person) VALUES(idv,p,q);
 END LOOP;
 ELSIF _action='delete_menu' THEN
 DELETE FROM client_menus WHERE id=(_payload->>'id')::uuid AND contract_id=c AND status='planejado' RETURNING id INTO idv;
 ELSIF _action='serve' THEN
 PERFORM serve_client_menu((_payload->>'id')::uuid); idv:=(_payload->>'id')::uuid;
 ELSE RAISE EXCEPTION 'Ação inválida'; END IF;
 RETURN idv;
END $$;
REVOKE ALL ON FUNCTION public.manage_client_inventory(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manage_client_inventory(text,jsonb) TO authenticated;
-- Clients use the transaction wrapper; only it may call serve directly.
REVOKE ALL ON FUNCTION public.serve_client_menu(uuid) FROM authenticated;