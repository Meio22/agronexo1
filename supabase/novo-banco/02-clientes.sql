-- Etapa 2 (Clientes): rode depois de criar-banco.sql. Pode rodar mais de uma vez.
ALTER TABLE public.nfe_destinatarios
  ADD COLUMN IF NOT EXISTS tipo text,
  ADD COLUMN IF NOT EXISTS responsavel text,
  ADD COLUMN IF NOT EXISTS banco text,
  ADD COLUMN IF NOT EXISTS agencia text,
  ADD COLUMN IF NOT EXISTS conta text;

-- Um CPF ou CNPJ por cooperativa, com ou sem pontuação
CREATE UNIQUE INDEX IF NOT EXISTS nfe_destinatarios_documento_unico
  ON public.nfe_destinatarios (organization_id, upper(regexp_replace(documento, '[^0-9A-Za-z]', '', 'g')))
  WHERE documento ~ '[0-9A-Za-z]';
