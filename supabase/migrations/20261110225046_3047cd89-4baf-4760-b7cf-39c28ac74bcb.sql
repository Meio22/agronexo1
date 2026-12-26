update public.radar_chamadas c set uf = m.uf, codigo_ibge = coalesce(c.codigo_ibge, m.codigo_ibge), lat = coalesce(c.lat, m.lat), lng = coalesce(c.lng, m.lng)
from (select distinct on (lower(nome)) lower(nome) n, uf, codigo_ibge, lat, lng from public.radar_municipios order by lower(nome), (uf='TO') desc) m
where c.uf is null and c.municipio is not null and lower(c.municipio) = m.n;
update public.radar_fontes f set ativo = false
from public.radar_perfil p
where p.organization_id = f.organization_id and coalesce(array_length(p.ufs,1),0) > 0 and f.municipio ~ '/[A-Za-z]{2}$' and not (upper(right(f.municipio,2)) = any(p.ufs));