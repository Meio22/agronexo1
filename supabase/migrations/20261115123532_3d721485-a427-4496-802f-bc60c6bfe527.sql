CREATE TABLE public.training_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'Geral',
  sort_order integer NOT NULL DEFAULT 0,
  storage_path text,
  youtube_url text,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_videos TO authenticated;
GRANT ALL ON public.training_videos TO service_role;
ALTER TABLE public.training_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gestor gerencia treinamentos" ON public.training_videos FOR ALL TO authenticated
  USING (public.is_system_manager()) WITH CHECK (public.is_system_manager());
CREATE POLICY "usuarios veem publicados" ON public.training_videos FOR SELECT TO authenticated USING (is_published);
CREATE TRIGGER trg_training_videos_upd BEFORE UPDATE ON public.training_videos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "training read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'training-videos');
CREATE POLICY "training insert gestor" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'training-videos' AND public.is_system_manager());
CREATE POLICY "training update gestor" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'training-videos' AND public.is_system_manager());
CREATE POLICY "training delete gestor" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'training-videos' AND public.is_system_manager());