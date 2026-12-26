-- Corrigir paths de arquivos de contratos que começam com 'contracts/'
UPDATE contracts 
SET contract_file_path = REPLACE(contract_file_path, 'contracts/', '') 
WHERE contract_file_path LIKE 'contracts/%';