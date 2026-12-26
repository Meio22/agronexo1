# Corrigir erro ao criar acesso do App do Cliente

## O problema

Ao salvar um novo usuário externo aparece: "new row violates row-level security policy for table external_users".

Causa confirmada: a criação usa `supabase.auth.signUp` no navegador. Como o cadastro já entra logado automaticamente, a sessão do admin é trocada pela sessão do novo usuário no meio do processo. O registro em `external_users` só pode ser criado por um administrador (política `is_admin_user()`), e nesse momento quem está logado é o próprio usuário recém-criado — então o banco bloqueia. Efeito colateral: o admin perde a própria sessão.

## A correção

Criar o usuário externo por uma função de servidor (Edge Function), no mesmo padrão já usado em `create-user`:

- Nova Edge Function `create-external-user` que:
  - valida que quem chamou é admin da organização;
  - cria (ou reaproveita, se já existir) a conta de e-mail com senha já confirmada;
  - cria o perfil, o papel `external` e o vínculo em `external_users` com o contrato;
  - impede passar de 2 acessos por contrato e evita duplicidade do mesmo e-mail no mesmo contrato;
  - retorna mensagens claras de erro (e-mail já usado, limite atingido, senha curta).
- `ExternalUserModal` passa a chamar essa função em vez de `auth.signUp` + inserts diretos. A sessão do admin permanece intacta.
- Edição (nome, contrato, ativo/inativo) continua como está, pois roda com a sessão do admin.

## Detalhes técnicos

- `supabase/functions/create-external-user/index.ts` usando `SUPABASE_SERVICE_ROLE_KEY`, com CORS e verificação do JWT do chamador.
- Verificação de admin no servidor com base em `profiles.role = 'admin' AND is_active`, alinhada à função `is_admin_user()` do banco.
- Sem alterações de schema; as políticas RLS atuais de `external_users` permanecem.
