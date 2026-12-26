-- user_permissions: administrador só lê e altera permissões de usuários da própria cooperativa.
-- Antes bastava ser administrador de qualquer uma.
CREATE OR REPLACE FUNCTION public.can_manage_user_permissions(_target uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER -- precisa ver o vínculo do outro usuário, que a RLS pode esconder
SET search_path = public
AS $$
  SELECT public.is_admin_user() AND EXISTS (
    SELECT 1
    FROM public.user_organizations me
    JOIN public.user_organizations target ON target.organization_id = me.organization_id
    WHERE me.user_id = auth.uid()
      AND me.role IN ('owner', 'admin')
      AND target.user_id = _target
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_manage_user_permissions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_user_permissions(uuid) TO authenticated;

-- Regras se somam: uma antiga que sobrasse manteria o acesso amplo. Por isso todas são recriadas.
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_permissions' LOOP
    EXECUTE format('DROP POLICY %I ON public.user_permissions', r.policyname);
  END LOOP;
END $$;

CREATE POLICY "Users can view own permissions" ON public.user_permissions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Org admins manage permissions of their org" ON public.user_permissions
  FOR ALL TO authenticated
  USING (public.can_manage_user_permissions(user_id))
  WITH CHECK (public.can_manage_user_permissions(user_id));
