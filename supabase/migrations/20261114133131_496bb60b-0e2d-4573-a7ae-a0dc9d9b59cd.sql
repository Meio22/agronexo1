DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['create_stock_from_validated_production','enforce_external_users_limit','ensure_single_default_org','handle_new_user','notify_contract_product_member_linked','notify_cooperativas_tomada_preco','notify_cooperative_document_inserted','notify_purchase_campaign_open','notify_route_production_validated','protect_organization_critical_fields','update_category_references','update_product_references','trigger_send_push'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['get_master_users_for_system_manager','get_system_metrics','get_user_contract','get_user_contract_producers'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I FROM PUBLIC, anon', f);
  END LOOP;
END $$;
ALTER FUNCTION public.is_admin_user SET search_path = public;