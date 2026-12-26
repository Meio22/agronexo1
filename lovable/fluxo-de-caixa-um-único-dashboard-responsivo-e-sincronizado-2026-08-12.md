# Fluxo de Caixa: um único dashboard, responsivo e sincronizado

Hoje a página Financeiro > Fluxo de Caixa mostra dois blocos de indicadores:

- Na página: 6 cards (Receitas do Mês, Despesas do Mês, Saldo do Mês, A Receber, A Pagar, Saldo Projetado), fixos no mês corrente e filtrados só por Projeto.
- Dentro da aba Movimentações: mais 3 cards (Total Receitas, Total Despesas, Saldo), esses sim respeitando os filtros de tipo, projeto, titular e período.

Isso duplica informação, gera números divergentes na mesma tela e quebra o layout em telas menores (a grade de 6 colunas aperta os valores).

## O que será feito

1. Manter apenas um dashboard, no topo da página.
2. Remover os 3 cards duplicados de dentro da aba Movimentações.
3. Sincronizar o dashboard com os filtros de movimentações: os filtros (tipo, projeto, titular da conta, data inicial e final) passam a viver na página e valem tanto para a lista quanto para os indicadores.
4. Quando nenhum período for informado, o padrão continua sendo o mês corrente, com o rótulo do card indicando o período aplicado (ex.: "Receitas do período").
5. Deixar o dashboard responsivo: 1 coluna no celular, 2 no tablet, 3 no desktop e 6 apenas em telas largas, com valores em fonte adaptativa e sem estouro de texto.
6. O filtro de Projeto do cabeçalho da página deixa de ser duplicado — passa a ser o mesmo usado pelas movimentações.

Nas demais abas (Contas, Recorrentes, Relatórios etc.) o dashboard continua visível com o mesmo comportamento, apenas sem os filtros específicos de movimentação aplicáveis a elas.

## Detalhes técnicos

- `src/pages/CashFlow.tsx`: elevar o estado de filtros (`filterType`, `filterProject`, `filterAccountHolder`, `filterStartDate`, `filterEndDate`) para a página e passá-lo por props a `CashMovementsTab`; usar esse estado nas queries de `cash_inflows` / `cash_outflows` (intervalo de datas dinâmico, com fallback ao mês corrente) e nas de `accounts_payable` / `accounts_receivable` (filtro de projeto).
- Extrair os cards para `src/components/cashflow/CashflowSummaryCards.tsx`, com grade `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6`, título `text-xs sm:text-sm`, valor `text-lg sm:text-xl xl:text-2xl` e `truncate`/`break-words` para valores longos.
- `src/components/cashflow/CashMovementsTab.tsx`: remover o bloco de 3 cards (linhas ~624-663) e receber filtros/handlers via props, mantendo a UI de filtros renderizada dentro da aba (fonte única de estado na página).
- Cores continuam via tokens semânticos existentes; nenhuma mudança de banco de dados ou regra de negócio.
