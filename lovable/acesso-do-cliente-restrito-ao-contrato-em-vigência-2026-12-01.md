# Acesso do cliente restrito ao contrato em vigência

## Causa confirmada
- Os 2 acessos criados no contrato atual (3f2017ba…) ficaram com perfil "user" (só o papel extra "external" foi gravado). O sistema decide "é cliente?" pelo perfil, então eles entram como usuário da cooperativa e abrem o app interno.
- Além disso, ao entrar, o app interno grava automaticamente o papel "user" para quem tem perfil "user", ampliando o acesso desses clientes.
- O acesso antigo (contrato 2f61…) foi criado corretamente com perfil "external".

## O que será feito
1. **Criação do acesso**: ao cadastrar um acesso de cliente, o perfil passa a ser "Cliente" (external), sem papel de usuário interno e sem vínculo com a organização.
2. **Corrigir os acessos já criados**: os 2 clientes do contrato atual passam a ser "Cliente"; qualquer papel "user"/"admin" indevido deles é removido.
3. **Bloqueio no app da cooperativa**: qualquer pessoa com papel ou perfil de cliente que tente entrar em /auth ou em telas internas é desconectada do app interno e enviada para o login do App do Cliente da sua cooperativa (/<slug>/cliente/login). O app não "promove" mais clientes a usuário.
4. **Só contrato em vigência**: o App do Cliente libera o acesso apenas se o vínculo estiver ativo e o contrato estiver ativo, dentro do período (início ≤ hoje ≤ fim) e não encerrado. Fora disso, mostra a mensagem "Contrato fora de vigência" em vez dos dados.
5. **Dados exclusivos do contrato**: todas as telas do App do Cliente (contrato, produtos, pedidos, solicitações) filtram pelo contrato vinculado; regras de acesso no banco garantem que o cliente só lê o próprio contrato, seus produtos e suas solicitações — mesmo se tentar acessar outro endereço.

## Detalhes técnicos
- `create-external-user`: `profiles.role = 'external'` no insert/update; apagar `user_roles` admin/user do usuário; não criar `user_organizations`. Mesmo ajuste na edição (`ExternalUserModal`) se ela alterar papel.
- Migração de dados: `update profiles set role='external' where user_id in (select user_id from external_users)`, `delete from user_roles where role in ('user','admin') and user_id in (...)` (exceto quem também está em `user_organizations`).
- `useUserProfile`: `isExternalUser` considera também `user_roles.external`; não fazer upsert de 'user' para externos. `ProtectedRoute` e `Auth.tsx`: externo → signOut + redirect para `/<slug>/cliente/login` (slug via contrato → organização).
- `ClientPortalContext`: novo erro `'expired'` com regra pura `isContractInForce(contract, today)` em `src/lib/` + teste Vitest (TZ America/Sao_Paulo).
- RLS: revisar `contracts`, `contract_products`, `client_delivery_requests(_items)`, `delivery_routes` para externos usando `get_user_contract(auth.uid())` e vigência; garantir que externos não passem nas políticas por organização.
- Verificação: login com um cliente de teste → abre só o App do Cliente; contrato vencido → mensagem de fora de vigência.
