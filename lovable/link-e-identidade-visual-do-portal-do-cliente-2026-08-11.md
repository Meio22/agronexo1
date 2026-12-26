# Link e identidade visual do Portal do Cliente

Hoje, na aba **App do Cliente** de um contrato, o link é montado com o endereço da janela atual (`window.location.origin`), o que gera URLs de preview em vez do endereço oficial. O App do Cooperado já resolve isso com um helper próprio, e é essa mesma regra que será aplicada aqui.

## O que muda

1. **Link personalizado do portal**
   - Usar o mesmo helper do App do Cooperado para montar o link do cliente:
     - Link oficial (para compartilhar): `https://coopergestao.institutomeio.app.br/<slug>/cliente/login`
     - Link de teste (ambiente atual): `<origem atual>/<slug>/cliente/login`
   - Exibir os dois campos com botões de copiar e abrir, no mesmo formato visual usado na configuração do App do Cooperado.
   - Se a cooperativa ainda não tiver slug, mostrar aviso orientando a definir o slug em Configurações.

2. **Mesmo logo/identidade do App do Cooperado**
   - Login e cabeçalho do Portal do Cliente passam a usar a mesma fonte de marca do app do cooperado: `logo_url`, `app_display_name` e `app_primary_color` da organização.
   - Fallback igual ao do app do cooperado (ícone/nome da cooperativa) quando não houver logo.
   - Botões e destaques do portal usam a cor primária configurada, como no app do cooperado.

## Detalhes técnicos

- Adicionar em `src/lib/appUrl.ts` os helpers `buildClientUrl(slug, suffix)` e `buildPublicClientUrl(slug)` reaproveitando `APEX_DOMAIN` (sem duplicar lógica).
- `src/components/contracts/ContractClientAppTab.tsx`: substituir o `portalUrl` atual pelos dois links (produção/preview) com copiar e abrir.
- `src/components/client/ClientPortalLayout.tsx` e `src/pages/client/ClientLogin.tsx`: consumir `app_display_name` e `app_primary_color` do `AppOrgContext` (garantindo que esses campos venham no select) e aplicar a mesma marcação de logo do `MemberAppLayout`.
- Sem alterações de banco de dados.
