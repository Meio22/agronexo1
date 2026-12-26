# Página "App do Cooperado" no sistema de gestão

Hoje existe a página de monitoramento em `/app-cooperado/monitoramento` e, separadamente, uma aba "App do Cooperado" dentro de Configurações. A ideia é reunir tudo em uma única página do menu lateral.

## O que muda

1. **Nova página unificada** em `/app-cooperado`, com o título "App do Cooperado" e duas abas:
   - **Monitoramento** — os KPIs, gráficos e a tabela de cooperados que já existem hoje (sem alteração de conteúdo).
   - **Configurações do App** — exatamente o conteúdo da aba atual de Configurações: logo, nome de exibição, cor principal, mensagem de boas-vindas e os links de acesso do app.

2. **Configurações fica mais limpa**: a aba "App do Cooperado" é removida de `/settings`, restando Usuários Internos, Usuários Externos e Carteirinhas.

3. **Menu lateral**: o item "App do Cooperado" passa a apontar para `/app-cooperado` (a rota antiga `/app-cooperado/monitoramento` continua funcionando, redirecionando para a nova página, para não quebrar links salvos).

4. **Controle de acesso**: a permissão de página passa a ser `/app-cooperado`. A aba de configurações continua respeitando a regra atual de só permitir edição para administradores da organização.

## Detalhes técnicos

- Novo `src/pages/MemberAppPage.tsx` com `Tabs` (`monitoramento` / `configuracoes`), reaproveitando `AppCooperadoSettingsTab` e o conteúdo atual de `MemberAppMonitoring`.
- `MemberAppMonitoring.tsx` vira o conteúdo da aba de monitoramento (sem o cabeçalho próprio, que sobe para a página).
- `src/App.tsx`: rota `/app-cooperado` protegida + redirect de `/app-cooperado/monitoramento`.
- `src/pages/Settings.tsx`: remover `TabsTrigger`/`TabsContent` de `app_cooperado` e o import não usado.
- `src/components/Layout.tsx` e `src/hooks/useUserPermissions.ts`: atualizar o path para `/app-cooperado`.
