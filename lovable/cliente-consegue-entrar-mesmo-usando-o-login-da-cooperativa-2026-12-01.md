# Cliente consegue entrar mesmo usando o login da cooperativa

## Causa confirmada
- Os registros de acesso mostram os dois clientes deste contrato (david.caio2024@… e web@institutomeio…) entrando com sucesso e sendo desconectados no mesmo segundo.
- O contrato deles está ativo e em vigência (30/01/2026 a 30/12/2026), e as permissões estão corretas, então o problema não é o vínculo.
- Eles entram pela tela de login da cooperativa. A proteção criada há pouco detecta que é um cliente, **encerra a sessão** e manda para o login do App do Cliente. Para o cliente, parece que a senha "não funcionou" e ele volta para outro login.

## O que será feito
1. Quando um cliente entrar pela tela da cooperativa, ele **continua conectado** e vai direto para o App do Cliente da cooperativa dele (/cooafeto/cliente), sem pedir a senha de novo. Ele continua sem acesso a nenhuma tela interna.
2. Se o cliente abrir o login do App do Cliente já estando conectado, ele vai direto para o painel.
3. A mensagem "Contrato fora de vigência" continua valendo para contratos vencidos ou inativos.

## Detalhes técnicos
- `ProtectedRoute` › `ExternalClientRedirect`: remover `supabase.auth.signOut()`; destino `/${slug}/cliente` (sem slug → signOut + `/auth` com aviso).
- `ClientLogin`: no carregamento, se houver sessão com vínculo ativo em `external_users`, `navigate(/${orgSlug}/cliente)`.
- Verificação: conferir nos registros de acesso que o login não é seguido de logout; navegador com sessão de cliente não é possível sem a senha.
