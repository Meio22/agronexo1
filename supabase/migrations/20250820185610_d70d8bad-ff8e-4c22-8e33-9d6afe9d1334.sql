-- Corrigir categorizações incorretas na tabela products
UPDATE products SET category = 'LEGUMES' WHERE UPPER(name) LIKE '%MELANCIA%';
UPDATE products SET category = 'LEGUMES' WHERE UPPER(name) LIKE '%ABÓBORA%' OR UPPER(name) LIKE '%ABOBORA%';

-- Padronizar categorias (remover espaços extras)
UPDATE products SET category = TRIM(category) WHERE category IS NOT NULL;

-- Padronizar nomes de categorias para consistência
UPDATE products SET category = 'FRUTAS' WHERE category = 'FRUTA';
UPDATE products SET category = 'PROCESSADOS' WHERE category IN ('PROCESSADO', 'BENEFICIADOS');
UPDATE products SET category = 'HORTALIÇAS' WHERE category = 'HORTALIÇA';
UPDATE products SET category = 'RAÍZES' WHERE category = 'TUBÉRCULO';