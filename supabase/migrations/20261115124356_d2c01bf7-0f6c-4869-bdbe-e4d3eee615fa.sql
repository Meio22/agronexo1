-- Perfis: exclusão só por admin da mesma organização
DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND cmd='DELETE' LOOP
    EXECUTE format('DROP POLICY %I ON public.profiles', r.policyname);
  END LOOP;
END $$;
CREATE POLICY "Org admins delete profiles of their org" ON public.profiles FOR DELETE TO authenticated
  USING (organization_id IS NOT NULL AND public.has_org_role(organization_id, 'admin'::org_role));

-- Marketplace: isolamento pela organização do contrato / produção
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies WHERE schemaname='public' AND tablename IN ('marketplace_offers','marketplace_contracts') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;
CREATE POLICY "org manages marketplace_contracts" ON public.marketplace_contracts FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND public.user_has_org_access(c.organization_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND public.user_has_org_access(c.organization_id)));
CREATE POLICY "external sees own marketplace_contract" ON public.marketplace_contracts FOR SELECT TO authenticated
  USING (contract_id = public.get_user_contract(auth.uid()));
CREATE POLICY "org manages marketplace_offers" ON public.marketplace_offers FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.member_production mp WHERE mp.id = production_id AND public.user_has_org_access(mp.organization_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.member_production mp WHERE mp.id = production_id AND public.user_has_org_access(mp.organization_id)));

-- Arquivos: tirar acesso anônimo de escrita/leitura
DROP POLICY IF EXISTS "Allow public access to contracts bucket" ON storage.objects;
CREATE POLICY "contracts bucket authenticated" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'contracts') WITH CHECK (bucket_id = 'contracts');
DROP POLICY IF EXISTS "Allow public uploads to cooperative-participation bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow public updates to cooperative-participation bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow public deletes from cooperative-participation bucket" ON storage.objects;
CREATE POLICY "coop-participation write authenticated" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'cooperative-participation');
CREATE POLICY "coop-participation update authenticated" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'cooperative-participation');
CREATE POLICY "coop-participation delete authenticated" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'cooperative-participation');