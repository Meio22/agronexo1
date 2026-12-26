DO $$
DECLARE org uuid; c uuid:=gen_random_uuid(); otherc uuid:=gen_random_uuid(); uid uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); otherp uuid:=gen_random_uuid(); requestid uuid:=gen_random_uuid(); menu uuid; receipt uuid; bal numeric; snapshot jsonb; blocked boolean;
BEGIN
 SELECT id INTO org FROM public.organizations LIMIT 1;
 IF org IS NULL THEN RAISE EXCEPTION 'Teste requer organização'; END IF;
 BEGIN
 INSERT INTO public.contracts(id,name,type,organization_id,is_active,start_date,end_date) VALUES(c,'[Teste transacional estoque]','PNAE',org,true,current_date-1,current_date+2),(otherc,'[Teste isolamento estoque]','PNAE',org,true,current_date-1,current_date+2);
 INSERT INTO public.contract_products(id,contract_id,organization_id,product_type,quantity,unit,value_per_unit) VALUES(p,c,org,'Melancia teste',100,'kg',3),(otherp,otherc,org,'Outro contrato teste',100,'kg',3);
 INSERT INTO public.external_users(user_id,contract_id,is_active) VALUES(uid,c,true);
 PERFORM set_config('request.jwt.claim.sub',uid::text,true);
 INSERT INTO public.client_delivery_requests(id,organization_id,contract_id,requested_by,requested_date,status) VALUES(requestid,org,c,uid,current_date,'requested');
 INSERT INTO public.client_delivery_request_items(request_id,contract_product_id,product_type,quantity,unit,value_per_unit) VALUES(requestid,p,'Melancia teste',10,'kg',3);
 UPDATE public.client_delivery_requests SET status='delivered' WHERE id=requestid;
 PERFORM public.sync_client_stock(c);PERFORM public.sync_client_stock(c);
 SELECT SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END) INTO bal FROM public.client_stock_movements WHERE contract_id=c;
 IF bal<>10 THEN RAISE EXCEPTION 'Falha: importação esperava 10, obteve %',bal; END IF;
 PERFORM public.manage_client_inventory('movement',jsonb_build_object('product_id',p,'kind','saida','origin','manual','quantity',2));
 menu:=public.manage_client_inventory('save_menu',jsonb_build_object('date',current_date,'meal','Almoço','people',120,'items',jsonb_build_array(jsonb_build_object('product_id',p,'qty_per_person',0.05))));
 PERFORM public.manage_client_inventory('serve',jsonb_build_object('id',menu));PERFORM public.manage_client_inventory('serve',jsonb_build_object('id',menu));
 SELECT SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END) INTO bal FROM public.client_stock_movements WHERE contract_id=c;
 IF bal<>2 THEN RAISE EXCEPTION 'Falha: baixa única de cardápio esperava 2, obteve %',bal; END IF;
 blocked:=false;
 BEGIN PERFORM public.manage_client_inventory('movement',jsonb_build_object('product_id',p,'kind','saida','origin','manual','quantity',3)); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Falha: estoque negativo não foi bloqueado'; END IF;
 blocked:=false;
 BEGIN PERFORM public.manage_client_inventory('movement',jsonb_build_object('product_id',otherp,'kind','saida','origin','manual','quantity',1)); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Falha: produto de outro contrato não foi bloqueado'; END IF;
 blocked:=false;
 BEGIN PERFORM public.get_my_client_stock(otherc); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Falha: consulta de outro contrato não foi bloqueada'; END IF;
 SELECT id INTO receipt FROM public.client_stock_movements WHERE contract_id=c AND origin='entrega';
 PERFORM public.manage_client_inventory('confirm',jsonb_build_object('id',receipt,'quantity',9,'expires_on',current_date+3));
 PERFORM public.manage_client_inventory('confirm',jsonb_build_object('id',receipt,'quantity',8,'expires_on',current_date+3));
 SELECT SUM(CASE WHEN kind='saida' THEN -quantity ELSE quantity END) INTO bal FROM public.client_stock_movements WHERE contract_id=c;
 IF bal<>1 THEN RAISE EXCEPTION 'Falha: conferência única esperava 1, obteve %',bal; END IF;
 snapshot:=public.get_my_client_stock(c);
 IF (snapshot->'products'->0->>'balance')::numeric<>1 THEN RAISE EXCEPTION 'Falha: leitura do saldo'; END IF;
 UPDATE public.contracts SET end_date=current_date-2 WHERE id=c;
 blocked:=false;
 BEGIN PERFORM public.manage_client_inventory('movement',jsonb_build_object('product_id',p,'kind','saida','origin','manual','quantity',1)); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Falha: contrato vencido permitiu movimentação'; END IF;
 -- Roll back the entire fixture subtransaction after all assertions pass.
 RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='client stock transactional tests passed';
 EXCEPTION WHEN no_data_found THEN RAISE NOTICE 'client stock transactional tests passed (fixtures rolled back)';
 END;
END $$;