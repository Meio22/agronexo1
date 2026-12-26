CREATE TABLE public.radar_cron_token (id int PRIMARY KEY DEFAULT 1, token text NOT NULL DEFAULT encode(extensions.gen_random_bytes(32),'hex'));
GRANT ALL ON public.radar_cron_token TO service_role;
ALTER TABLE public.radar_cron_token ENABLE ROW LEVEL SECURITY;
INSERT INTO public.radar_cron_token (id) VALUES (1);