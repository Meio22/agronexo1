
-- Normalize product_type strings across tables (trim + collapse whitespace)
UPDATE public.member_production
SET product_type = trim(regexp_replace(product_type, '\s+', ' ', 'g'))
WHERE product_type IS DISTINCT FROM trim(regexp_replace(product_type, '\s+', ' ', 'g'));

UPDATE public.contract_products
SET product_type = trim(regexp_replace(product_type, '\s+', ' ', 'g'))
WHERE product_type IS DISTINCT FROM trim(regexp_replace(product_type, '\s+', ' ', 'g'));

UPDATE public.stock_items
SET product_type = trim(regexp_replace(product_type, '\s+', ' ', 'g'))
WHERE product_type IS DISTINCT FROM trim(regexp_replace(product_type, '\s+', ' ', 'g'));

UPDATE public.crops
SET product_type = trim(regexp_replace(product_type, '\s+', ' ', 'g'))
WHERE product_type IS DISTINCT FROM trim(regexp_replace(product_type, '\s+', ' ', 'g'));

UPDATE public.products
SET name = trim(regexp_replace(name, '\s+', ' ', 'g'))
WHERE name IS DISTINCT FROM trim(regexp_replace(name, '\s+', ' ', 'g'));
