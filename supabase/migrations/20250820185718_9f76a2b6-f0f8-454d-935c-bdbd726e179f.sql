-- Habilitar RLS para as tabelas restantes que precisam
ALTER TABLE public.crops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_production ENABLE ROW LEVEL SECURITY;