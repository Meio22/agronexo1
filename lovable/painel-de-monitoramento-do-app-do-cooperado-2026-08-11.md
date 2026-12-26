# Painel de Monitoramento do App do Cooperado

Nova página no sistema de gestão para acompanhar adoção e uso do app pelos cooperados da organização atual.

## Estado atual verificado

- `members` já guarda `app_password_hash`, `app_password_set_at` e `app_last_login_at` (atualizado a cada login pela função `member-auth`).
- Hoje, na base: 180 membros, 12 com senha criada, 11 já acessaram e 11 com acesso nos últimos 30 dias.
- Existem dados de uso gerados pelo app: `member_cashflow_entries`, `purchase_campaign_adhesions`, `member_push_tokens`, `member_notifications` e `member_production`.
- Não há hoje um registro de eventos/telas acessadas — o monitoramento será baseado nesses dados já existentes (sem alterar o banco).

## O que o painel mostra

**Cartões de indicadores**
- Cooperados com acesso liberado (senha criada) x total de membros ativos, com % de adoção.
- Cooperados que já acessaram alguma vez.
- Ativos nos últimos 7 e 30 dias.
- Dispositivos com notificações push habilitadas.

**Gráficos**
- Evolução mensal de acessos liberados (senhas criadas) nos últimos 12 meses.
- Uso por funcionalidade no período selecionado: lançamentos de fluxo de caixa, adesões a compras coletivas, produções registradas, notificações recebidas/lidas.

**Tabela de cooperados**
- Nome, matrícula, situação do acesso (Sem acesso / Nunca acessou / Ativo / Inativo há X dias), último acesso, push habilitado e nº de lançamentos no período.
- Busca por nome/CPF, filtro por situação, ordenação por último acesso e exportação para XLSX (usando o utilitário já existente).

**Filtro de período** no topo (7 / 30 / 90 dias ou mês corrente), aplicado aos gráficos e às contagens de uso.

## Onde fica

- Rota `/app-cooperado/monitoramento` dentro do layout do sistema, com item no menu lateral (grupo do App do Cooperado), sujeito ao controle de permissões de página já existente.

## Detalhes técnicos

- Nova página `src/pages/MemberAppMonitoring.tsx` + hook `src/hooks/useMemberAppMonitoring.ts`.
- Consultas via cliente Supabase, sempre filtradas por `organization_id` (`useOrganizationId`), respeitando RLS. Sem migração de banco.
- Agregações feitas no cliente a partir de consultas enxutas (seleção apenas das colunas necessárias, respeitando o limite de 1000 linhas com paginação quando preciso).
- Gráficos com `recharts`, cartões com os componentes shadcn já usados em `GestorMonitoramento.tsx`; datas no fuso `America/Sao_Paulo`.
- Registro de rota em `src/App.tsx` e entrada de menu em `src/components/Layout.tsx`.

## Fora do escopo (possível evolução)

Rastreamento fino de navegação (telas abertas, tempo de sessão) exigiria uma nova tabela de eventos e instrumentação do app — pode ser feito depois, se desejar.
