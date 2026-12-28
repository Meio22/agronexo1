-- Convite por e-mail de novos Gestores do Sistema. Pode ser rodado de novo sem perder dados.
BEGIN;

-- Quem grava é só a função invite-gestor (service_role).
-- O papel sai DESTA tabela, nunca dos metadados do usuário: o próprio usuário consegue alterar os metadados dele.
CREATE TABLE IF NOT EXISTS public.gestor_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'enviado', 'aceito')),
  last_error text,
  sent_at timestamptz,
  accepted_at timestamptz,
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gestor_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Gestor do sistema consulta" ON public.gestor_invites;
CREATE POLICY "Gestor do sistema consulta" ON public.gestor_invites FOR SELECT TO authenticated USING (public.is_system_manager());
REVOKE ALL ON public.gestor_invites FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.gestor_invites TO authenticated;
GRANT ALL ON public.gestor_invites TO service_role;

-- Ao criar a senha (com o e-mail já confirmado pelo link), a pessoa vira gestora.
-- Roda na mesma transação da senha: ou grava os dois, ou nenhum.
CREATE OR REPLACE FUNCTION public.accept_gestor_invite() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE inv public.gestor_invites;
BEGIN
  UPDATE gestor_invites SET status = 'aceito', accepted_at = now(), last_error = NULL
   WHERE user_id = NEW.id AND status = 'enviado' AND email = lower(NEW.email)
  RETURNING * INTO inv;
  IF NOT FOUND THEN RETURN NEW; END IF;

  INSERT INTO profiles (user_id, name, email, role) VALUES (NEW.id, inv.name, NEW.email, 'user')
  ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, is_active = true;
  INSERT INTO user_roles (user_id, role) VALUES (NEW.id, 'system_manager') ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.accept_gestor_invite() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_gestor_invite_password ON auth.users;
CREATE TRIGGER on_gestor_invite_password AFTER UPDATE OF encrypted_password ON auth.users
FOR EACH ROW WHEN (NEW.email_confirmed_at IS NOT NULL AND COALESCE(NEW.encrypted_password, '') <> ''
  AND NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password)
EXECUTE FUNCTION public.accept_gestor_invite();

-- O que a tela de criar senha mostra a quem abriu o link.
CREATE OR REPLACE FUNCTION public.my_gestor_invite() RETURNS TABLE(name text, email text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT i.name, i.email, i.status FROM gestor_invites i WHERE i.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_gestor_invite() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_gestor_invite() TO authenticated;

-- Lista da tela Gestores: quem já tem acesso e quem ainda não aceitou.
CREATE OR REPLACE FUNCTION public.listar_gestores()
RETURNS TABLE(user_id uuid, invite_id uuid, name text, email text, status text, sent_at timestamptz, last_error text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_system_manager() THEN RAISE EXCEPTION 'Acesso negado: apenas Gestor do Sistema.' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT r.user_id, i.id, COALESCE(p.name::text, i.name), u.email::text, 'ativo'::text, i.sent_at, NULL::text
    FROM user_roles r JOIN auth.users u ON u.id = r.user_id
    LEFT JOIN profiles p ON p.user_id = r.user_id LEFT JOIN gestor_invites i ON i.user_id = r.user_id
   WHERE r.role = 'system_manager'
  UNION ALL
  SELECT i.user_id, i.id, i.name, i.email, i.status, i.sent_at, i.last_error FROM gestor_invites i WHERE i.status <> 'aceito';
END $$;
REVOKE ALL ON FUNCTION public.listar_gestores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_gestores() TO authenticated;

-- Tira o acesso de um gestor ou cancela um convite. Só a função invite-gestor chama.
-- Um pedido por vez, e quem pede precisa ser gestor e não pode ser o alvo: sempre sobra pelo menos um gestor.
-- (Sem nenhum gestor, a tela de login voltaria a oferecer a criação do primeiro a qualquer pessoa.)
CREATE OR REPLACE FUNCTION public.remover_gestor(_ator uuid, _alvo uuid, _convite uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE inv gestor_invites; conta uuid := _alvo;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('remover_gestor', 0));
  IF NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id = _ator AND role = 'system_manager') THEN RETURN 'sem_permissao'; END IF;

  IF _convite IS NOT NULL THEN
    SELECT * INTO inv FROM gestor_invites WHERE id = _convite FOR UPDATE;
    IF NOT FOUND THEN RETURN 'nao_encontrado'; END IF;
    IF inv.status = 'aceito' THEN RETURN 'ja_aceito'; END IF;
    DELETE FROM gestor_invites WHERE id = _convite;
    conta := inv.user_id;
  ELSE
    IF _alvo = _ator THEN RETURN 'voce_mesmo'; END IF;
    DELETE FROM user_roles WHERE user_id = _alvo AND role = 'system_manager';
    IF NOT FOUND THEN RETURN 'nao_encontrado'; END IF;
    DELETE FROM gestor_invites WHERE user_id = _alvo;
  END IF;

  -- Conta que só servia para isto é excluída: o link e a sessão param de valer e o e-mail pode ser convidado de novo
  -- (os papéis admin e user são gravados pela tela da cooperativa e, sem cooperativa, não dão acesso a nada)
  IF conta IS NOT NULL AND NOT EXISTS (SELECT 1 FROM user_organizations WHERE user_id = conta)
     AND NOT EXISTS (SELECT 1 FROM external_users WHERE user_id = conta)
     AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id = conta AND role NOT IN ('admin', 'user')) THEN
    BEGIN
      DELETE FROM auth.users WHERE id = conta;
    EXCEPTION WHEN foreign_key_violation THEN NULL; -- tem histórico no sistema: fica sem acesso, mas não some
    END;
  END IF;
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.remover_gestor(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remover_gestor(uuid, uuid, uuid) TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
