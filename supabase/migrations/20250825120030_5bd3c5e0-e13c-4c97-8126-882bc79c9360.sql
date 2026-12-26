-- Criar tabela de permissões de usuário para controle de acesso por página
CREATE TABLE public.user_permissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  page_route VARCHAR NOT NULL,
  can_access BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, page_route)
);

-- Habilitar RLS
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;

-- Políticas RLS - apenas admins podem gerenciar permissões
CREATE POLICY "Admins can view all user permissions" 
ON public.user_permissions 
FOR SELECT 
USING (is_admin_user());

CREATE POLICY "Admins can create user permissions" 
ON public.user_permissions 
FOR INSERT 
WITH CHECK (is_admin_user());

CREATE POLICY "Admins can update user permissions" 
ON public.user_permissions 
FOR UPDATE 
USING (is_admin_user());

CREATE POLICY "Admins can delete user permissions" 
ON public.user_permissions 
FOR DELETE 
USING (is_admin_user());

-- Criar trigger para atualizar updated_at
CREATE TRIGGER update_user_permissions_updated_at
BEFORE UPDATE ON public.user_permissions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();