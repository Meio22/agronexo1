-- Validade da CAF do cooperado. A situação (ativa, vence em breve, vencida) é calculada a partir desta data.
ALTER TABLE public.members ADD COLUMN IF NOT EXISTS caf_valid_until date;
COMMENT ON COLUMN public.members.caf_valid_until IS 'Data de validade da CAF/DAP';
