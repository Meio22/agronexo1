UPDATE public.organization_nfe_configs
SET crt = '1', cfop_padrao = '5101', csosn_padrao = '400'
WHERE organization_id = 'a1587ecc-3608-44f5-8885-9310934c97d6';

UPDATE public.products
SET cfop_padrao = '5101', csosn_padrao = '400', origem = COALESCE(origem, '0')
WHERE organization_id = 'a1587ecc-3608-44f5-8885-9310934c97d6' AND is_active;