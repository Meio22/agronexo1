-- Habilitar RLS para tabelas que têm políticas mas RLS desabilitado
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revenue_types ENABLE ROW LEVEL SECURITY;