CREATE TABLE public.radar_municipios (
  codigo_ibge text PRIMARY KEY,
  nome text NOT NULL,
  uf text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL
);
GRANT SELECT ON public.radar_municipios TO authenticated;
GRANT ALL ON public.radar_municipios TO service_role;
ALTER TABLE public.radar_municipios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "logged users read municipios" ON public.radar_municipios FOR SELECT TO authenticated USING (true);

ALTER TABLE public.radar_perfil ADD COLUMN base_municipio text, ADD COLUMN base_codigo_ibge text, ADD COLUMN base_lat double precision, ADD COLUMN base_lng double precision, ADD COLUMN raio_km int;
ALTER TABLE public.radar_chamadas ADD COLUMN codigo_ibge text, ADD COLUMN lat double precision, ADD COLUMN lng double precision;
ALTER TABLE public.radar_fontes ADD COLUMN municipio text, ADD COLUMN distancia_km numeric, ADD COLUMN sugerida_por_ia boolean NOT NULL DEFAULT false, ADD COLUMN verificada boolean NOT NULL DEFAULT false;