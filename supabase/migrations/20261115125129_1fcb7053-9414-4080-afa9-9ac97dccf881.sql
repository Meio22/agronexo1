DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies
    WHERE schemaname='public' AND tablename LIKE 'pnae\_%' AND NOT ('service_role' = ALL(roles))
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'pnae\_%' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', r.tablename);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', r.tablename);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=r.tablename AND policyname='service role only') THEN
      EXECUTE format('CREATE POLICY "service role only" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', r.tablename);
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON public.radar_cron_token FROM anon, authenticated;