# Liberar emissão de NF-e para o usuário Ivoney

## Causa
- O perfil de Ivoney (ivoneysilvass@gmail.com) está como **admin**, mas o vínculo dele com a Cooafeto está como **user**.
- A emissão de notas confere o papel do vínculo com a organização e só aceita dono, administrador ou gerente. Por isso a emissão é recusada ("Permissão insuficiente para operações fiscais").

## Correção
1. Alterar o papel do vínculo de Ivoney com a Cooafeto de `user` para `admin`.
2. Evitar que isso se repita: quando o papel de um usuário for alterado em Configurações, atualizar também o vínculo com a organização ativa, para que os dois fiquem sempre iguais.
3. Mostrar uma mensagem clara na tela de NF-e quando o usuário não tiver permissão fiscal ("Seu usuário não tem permissão para emitir notas. Peça ao administrador.").

## Detalhes técnicos
- Dados: `user_organizations` (user_id 50426094-..., org a1587ecc-...) role `user` -> `admin`; `profiles.role` já é `admin`.
- `requireOrgAccess` em `_shared/notaas.ts` usa `ALLOWED_ROLES = owner/admin/manager` sobre `user_organizations.role`.
- Sincronizar `user_organizations.role` na tela/função de edição de papel do usuário (Settings / create-user).
- Tratar o 403 no `NFeForm` com toast amigável.
