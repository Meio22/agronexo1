
-- Adicionar novas colunas à tabela contracts
ALTER TABLE public.contracts 
ADD COLUMN contract_file_path TEXT,
ADD COLUMN start_date DATE,
ADD COLUMN end_date DATE,
ADD COLUMN total_value NUMERIC(10,2);

-- Adicionar comentários para documentar as novas colunas
COMMENT ON COLUMN public.contracts.contract_file_path IS 'Caminho do arquivo do contrato anexado';
COMMENT ON COLUMN public.contracts.start_date IS 'Data de início do contrato';
COMMENT ON COLUMN public.contracts.end_date IS 'Data de término do contrato';
COMMENT ON COLUMN public.contracts.total_value IS 'Valor total do contrato';
