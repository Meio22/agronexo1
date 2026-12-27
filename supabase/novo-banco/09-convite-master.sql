-- Convite por e-mail do usuário master de cada cooperativa. Pode ser rodado de novo sem perder dados.

-- Um convite por cooperativa. Quem grava é só a função convidar-master (service_role).
-- O vínculo sai DESTA tabela, nunca dos metadados do usuário: o próprio usuário consegue alterar os metadados dele.
CREATE TABLE IF NOT EXISTS public.master_invites (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviado','aceito')),
  last_error text,
  sent_at timestamptz,
  accepted_at timestamptz,
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.master_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Gestor do sistema consulta" ON public.master_invites;
CREATE POLICY "Gestor do sistema consulta" ON public.master_invites FOR SELECT TO authenticated USING (public.is_system_manager());
REVOKE ALL ON public.master_invites FROM anon, authenticated;
GRANT SELECT ON public.master_invites TO authenticated;
GRANT ALL ON public.master_invites TO service_role;

-- Ao criar a senha (com o e-mail já confirmado pelo link), vincula como dono da cooperativa.
-- Roda na mesma transação da senha: ou grava os dois, ou nenhum.
CREATE OR REPLACE FUNCTION public.accept_master_invite() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE inv public.master_invites;
BEGIN
  UPDATE master_invites SET status = 'aceito', accepted_at = now(), last_error = NULL
   WHERE user_id = NEW.id AND status = 'enviado' AND lower(email) = lower(NEW.email)
  RETURNING * INTO inv;
  IF NOT FOUND THEN RETURN NEW; END IF;

  INSERT INTO profiles (user_id, name, email, role, organization_id)
  VALUES (NEW.id, inv.name, NEW.email, 'user', inv.organization_id)
  ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, organization_id = EXCLUDED.organization_id, is_active = true;

  INSERT INTO user_organizations (user_id, organization_id, role, is_default)
  VALUES (NEW.id, inv.organization_id, 'owner', true)
  ON CONFLICT (user_id, organization_id) DO UPDATE SET role = 'owner', is_default = true;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.accept_master_invite() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_master_invite_password ON auth.users;
CREATE TRIGGER on_master_invite_password AFTER UPDATE OF encrypted_password ON auth.users
FOR EACH ROW WHEN (NEW.email_confirmed_at IS NOT NULL AND COALESCE(NEW.encrypted_password, '') <> ''
  AND NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password)
EXECUTE FUNCTION public.accept_master_invite();

-- O que a tela de criar senha mostra a quem abriu o link.
CREATE OR REPLACE FUNCTION public.my_master_invite()
RETURNS TABLE(organization_name text, name text, email text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT o.name::text, i.name, i.email, i.status FROM master_invites i JOIN organizations o ON o.id = i.organization_id WHERE i.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_master_invite() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_master_invite() TO authenticated;
