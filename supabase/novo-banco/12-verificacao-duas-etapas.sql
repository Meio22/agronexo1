-- Verificação em duas etapas: código de 6 dígitos por e-mail depois da senha.
-- Obrigatória para o gestor do sistema e os usuários master (owner/admin da cooperativa); opcional para os demais.
-- Nasce DESLIGADA. Só ligue depois de publicar a função auth-2fa e confirmar que o e-mail sai:
--   UPDATE public.auth_2fa_config SET ativo = true;
-- EMERGÊNCIA (e-mail parou e ninguém consegue entrar), no SQL Editor:
--   UPDATE public.auth_2fa_config SET ativo = false;
BEGIN;

CREATE TABLE IF NOT EXISTS public.auth_2fa_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  ativo boolean NOT NULL DEFAULT false
);
INSERT INTO public.auth_2fa_config DEFAULT VALUES ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.auth_2fa_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 5,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_2fa_codes_user ON public.auth_2fa_codes (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.auth_2fa_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_token_hash text NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  UNIQUE (user_id, session_token_hash)
);

-- Sem nenhuma regra de acesso: só a service_role (funções do servidor) enxerga.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['auth_2fa_config', 'auth_2fa_codes', 'auth_2fa_verifications'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- ===== Quem precisa =====
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS two_factor_enabled boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.papel_exige_2fa(_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = _user AND role = 'system_manager')
      OR EXISTS (SELECT 1 FROM user_organizations WHERE user_id = _user AND role IN ('owner', 'admin'))
$$;

-- Gestor e master nascem com a opção ligada
CREATE OR REPLACE FUNCTION public.marcar_2fa_obrigatorio() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE profiles SET two_factor_enabled = true
   WHERE user_id = NEW.user_id AND NOT two_factor_enabled AND papel_exige_2fa(NEW.user_id);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS marcar_2fa ON public.user_roles;
CREATE TRIGGER marcar_2fa AFTER INSERT OR UPDATE OF role ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.marcar_2fa_obrigatorio();
DROP TRIGGER IF EXISTS marcar_2fa ON public.user_organizations;
CREATE TRIGGER marcar_2fa AFTER INSERT OR UPDATE OF role ON public.user_organizations FOR EACH ROW EXECUTE FUNCTION public.marcar_2fa_obrigatorio();
UPDATE public.profiles SET two_factor_enabled = true WHERE NOT two_factor_enabled AND public.papel_exige_2fa(user_id);

-- ===== A sessão atual está liberada? =====
CREATE OR REPLACE FUNCTION public.sessao_atual_hash() RETURNS text
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT encode(sha256(convert_to(nullif(auth.jwt() ->> 'session_id', ''), 'UTF8')), 'hex')
$$;

CREATE OR REPLACE FUNCTION public.sessao_liberada() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NULL
      OR NOT (SELECT ativo FROM auth_2fa_config)
      OR EXISTS (SELECT 1 FROM auth_2fa_verifications
                  WHERE user_id = auth.uid() AND session_token_hash = sessao_atual_hash() AND expires_at > now())
      OR NOT (papel_exige_2fa(auth.uid())
              OR EXISTS (SELECT 1 FROM profiles WHERE user_id = auth.uid() AND two_factor_enabled))
$$;

-- O que a tela pergunta logo depois da senha. É a única chamada aceita antes do código.
CREATE OR REPLACE FUNCTION public.situacao_2fa() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT jsonb_build_object(
    'liberado', sessao_liberada(),
    'obrigatorio', papel_exige_2fa(auth.uid()),
    'gestor', is_system_manager(),
    'codigo_valido', COALESCE(c.used_at IS NULL AND c.expires_at > now() AND c.attempts < c.max_attempts, false),
    'reenvio_em', COALESCE(GREATEST(0, ceil(60 - extract(epoch FROM now() - c.created_at)))::int, 0))
  FROM (SELECT 1) x LEFT JOIN LATERAL
    (SELECT * FROM auth_2fa_codes WHERE user_id = auth.uid() ORDER BY created_at DESC LIMIT 1) c ON true
$$;

-- O próprio usuário liga ou desliga; gestor e master não desligam.
CREATE OR REPLACE FUNCTION public.definir_2fa(_ativo boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT _ativo AND papel_exige_2fa(auth.uid()) THEN
    RAISE EXCEPTION 'A verificação em duas etapas é obrigatória para o seu perfil.' USING ERRCODE = '42501';
  END IF;
  UPDATE profiles SET two_factor_enabled = _ativo WHERE user_id = auth.uid();
END $$;

-- ===== Usadas só pela função auth-2fa =====
-- Grava um código novo e invalida os anteriores. Devolve quantos segundos faltam quando ainda não pode reenviar.
CREATE OR REPLACE FUNCTION public.criar_codigo_2fa(_user uuid, _hash text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE ultimo timestamptz; hora int; antigo timestamptz; novo uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('2fa:' || _user, 0));
  SELECT max(created_at), count(*) FILTER (WHERE created_at > now() - interval '1 hour'), min(created_at) FILTER (WHERE created_at > now() - interval '1 hour')
    INTO ultimo, hora, antigo FROM auth_2fa_codes WHERE user_id = _user;
  IF ultimo > now() - interval '60 seconds' THEN
    RETURN jsonb_build_object('espera', ceil(60 - extract(epoch FROM now() - ultimo))::int);
  END IF;
  -- Teto por hora: sem ele, quem tem a senha poderia pedir códigos e chutar sem parar
  IF hora >= 10 THEN
    RETURN jsonb_build_object('espera', ceil(3600 - extract(epoch FROM now() - antigo))::int, 'limite', true);
  END IF;
  DELETE FROM auth_2fa_codes WHERE user_id = _user AND created_at < now() - interval '1 day';
  DELETE FROM auth_2fa_verifications WHERE user_id = _user AND expires_at < now();
  UPDATE auth_2fa_codes SET used_at = now() WHERE user_id = _user AND used_at IS NULL;
  INSERT INTO auth_2fa_codes (user_id, code_hash, expires_at) VALUES (_user, _hash, now() + interval '10 minutes') RETURNING id INTO novo;
  RETURN jsonb_build_object('id', novo);
END $$;

-- Gasta uma tentativa ANTES de comparar: pedidos simultâneos não passam do limite.
CREATE OR REPLACE FUNCTION public.tentar_codigo_2fa(_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c auth_2fa_codes;
BEGIN
  SELECT * INTO c FROM auth_2fa_codes WHERE user_id = _user ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF c.id IS NULL OR c.expires_at < now() THEN RETURN jsonb_build_object('erro', 'expirado'); END IF;
  IF c.attempts >= c.max_attempts THEN
    UPDATE auth_2fa_codes SET used_at = COALESCE(used_at, now()) WHERE id = c.id;
    RETURN jsonb_build_object('erro', 'limite');
  END IF;
  IF c.used_at IS NOT NULL THEN RETURN jsonb_build_object('erro', 'expirado'); END IF;
  UPDATE auth_2fa_codes SET attempts = attempts + 1 WHERE id = c.id;
  RETURN jsonb_build_object('id', c.id, 'hash', c.code_hash, 'restantes', c.max_attempts - c.attempts - 1);
END $$;

-- Código certo: marca como usado (uma vez só) e libera a sessão por 12 horas.
CREATE OR REPLACE FUNCTION public.concluir_2fa(_user uuid, _codigo uuid, _sessao text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE auth_2fa_codes SET used_at = now() WHERE id = _codigo AND user_id = _user AND used_at IS NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO auth_2fa_verifications (user_id, session_token_hash, expires_at)
  VALUES (_user, encode(sha256(convert_to(_sessao, 'UTF8')), 'hex'), now() + interval '12 hours')
  ON CONFLICT (user_id, session_token_hash) DO UPDATE SET verified_at = now(), expires_at = EXCLUDED.expires_at;
  RETURN true;
END $$;

-- ===== Bloqueio no servidor =====
-- Roda antes de toda chamada à API de dados: sem o código, a senha sozinha não lê nem grava nada.
CREATE OR REPLACE FUNCTION public.exigir_2fa() RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF current_setting('request.path', true) = '/rpc/situacao_2fa' OR sessao_liberada() THEN RETURN; END IF;
  RAISE SQLSTATE 'PT403' USING MESSAGE = '2FA_PENDENTE', HINT = 'Confirme o código enviado por e-mail.';
END $$;

REVOKE ALL ON FUNCTION public.papel_exige_2fa(uuid), public.marcar_2fa_obrigatorio(), public.criar_codigo_2fa(uuid, text),
  public.tentar_codigo_2fa(uuid), public.concluir_2fa(uuid, uuid, text), public.situacao_2fa(), public.definir_2fa(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_codigo_2fa(uuid, text), public.tentar_codigo_2fa(uuid), public.concluir_2fa(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.situacao_2fa(), public.definir_2fa(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.exigir_2fa(), public.sessao_liberada(), public.sessao_atual_hash() TO anon, authenticated, service_role;

-- Arquivos (fotos, contratos, comprovantes) e avisos em tempo real não passam pela API de dados: trava própria.
DROP POLICY IF EXISTS "Exige verificação em duas etapas" ON storage.objects;
CREATE POLICY "Exige verificação em duas etapas" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.sessao_liberada())) WITH CHECK ((SELECT public.sessao_liberada()));
DROP POLICY IF EXISTS "Exige verificação em duas etapas" ON public.client_notifications;
CREATE POLICY "Exige verificação em duas etapas" ON public.client_notifications AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.sessao_liberada())) WITH CHECK ((SELECT public.sessao_liberada()));

ALTER ROLE authenticator SET pgrst.db_pre_request = 'public.exigir_2fa';
COMMIT;
NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
