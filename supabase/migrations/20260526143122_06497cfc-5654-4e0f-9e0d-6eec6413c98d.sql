
INSERT INTO public.products (name, unit, is_active, organization_id)
SELECT 'Amendoim', 'kg', true, 'a1587ecc-3608-44f5-8885-9310934c97d6'
WHERE NOT EXISTS (
  SELECT 1 FROM public.products
  WHERE organization_id='a1587ecc-3608-44f5-8885-9310934c97d6'
  AND lower(name) LIKE 'amendoim%'
);

INSERT INTO public.member_production
  (organization_id, member_id, product_type, quantity, unit, production_date, available_until, acceptance_deadline, quality_grade, status, notes)
VALUES
  ('a1587ecc-3608-44f5-8885-9310934c97d6','d3d11fa6-ba97-4b3a-be78-e1d84890623c','MAMÃO COMUM',200,'kg','2026-05-25','2026-06-30','2026-05-10','A','pending','Registro manual - lançamento via WhatsApp não concluído pelo bot'),
  ('a1587ecc-3608-44f5-8885-9310934c97d6','d3d11fa6-ba97-4b3a-be78-e1d84890623c','Amendoim',200,'kg','2026-05-30','2026-06-30','2026-05-15','A','pending','Registro manual - lançamento via WhatsApp não concluído pelo bot'),
  ('a1587ecc-3608-44f5-8885-9310934c97d6','d3d11fa6-ba97-4b3a-be78-e1d84890623c','ABOBORA COMUM	',250,'kg','2026-04-28','2026-05-01','2026-04-13','A','pending','Registro manual - lançamento via WhatsApp não concluído pelo bot'),
  ('a1587ecc-3608-44f5-8885-9310934c97d6','d3d11fa6-ba97-4b3a-be78-e1d84890623c','LIMÃO ',100,'kg','2026-04-28','2026-05-01','2026-04-13','A','pending','Registro manual - lançamento via WhatsApp não concluído pelo bot');
