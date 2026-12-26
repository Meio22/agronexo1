
-- Adicionar campos bancários à tabela members
ALTER TABLE public.members 
ADD COLUMN bank_name character varying,
ADD COLUMN bank_code character varying,
ADD COLUMN branch character varying,
ADD COLUMN account_number character varying,
ADD COLUMN account_type character varying,
ADD COLUMN account_holder_name character varying,
ADD COLUMN pix_key character varying,
ADD COLUMN pix_key_type character varying;
