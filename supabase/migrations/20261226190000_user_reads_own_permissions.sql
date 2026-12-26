-- Antes só administradores liam user_permissions. Sem esta regra, o usuário comum
-- recebe uma lista vazia e o sistema entende que está tudo liberado.
-- Só leitura das próprias linhas: gravar continua restrito a administradores.
DROP POLICY IF EXISTS "Users can view own permissions" ON public.user_permissions;
CREATE POLICY "Users can view own permissions"
ON public.user_permissions
FOR SELECT
TO authenticated
USING (user_id = auth.uid());
