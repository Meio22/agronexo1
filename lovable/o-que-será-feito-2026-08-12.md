Adicionar filtro de "Titular da Conta" na aba "Visão Geral" dos relatórios de Fluxo de Caixa

## O que será feito

Incluir um filtro de **Titular da Conta** na aba **Visão Geral** da página `Relatórios` do Fluxo de Caixa, igual ao que já existe na aba `Movimentações`. Isso permitirá filtrar as receitas, despesas, gráficos e indicadores do relatório por titular da conta bancária vinculada.

## Arquivos que serão alterados

- `src/components/cashflow/ReportsTab.tsx` — componente principal da aba "Visão Geral".

## Mudanças técnicas

1. Estado e UI
   - Adicionar estado `selectedAccountHolder` com valor padrão `'all'`.
   - Incluir `<Select>` de "Titular da Conta" ao lado do filtro de projeto, preenchido com os titulares únicos das contas bancárias da organização.

2. Consultas ao banco
   - Carregar `bank_accounts` (id, account_holder) da organização atual.
   - Na query de `inflows` e `outflows`, fazer `select` com `bank_accounts(account_holder)` para poder filtrar.
   - Aplicar `eq('bank_account_id', ...)` quando um titular específico for selecionado — usando o id da conta correspondente, ou filtrar em memória quando houver múltiplas contas com o mesmo titular.

3. Agregações e gráficos
   - Aplicar o filtro de titular nos dados que alimentam:
     - cards de totais (receitas, despesas, saldo);
     - gráfico de fluxo diário;
     - gráfico de categorias;
     - gráfico de projetos;
     - evolução mensal.
   - Manter comportamento consistente: quando "Todos" estiver selecionado, nenhum filtro é aplicado.

4. Query keys
   - Atualizar `queryKey` das queries de inflows, outflows e evolução mensal para incluir `selectedAccountHolder`, garantindo cache correto entre diferentes filtros.

## Notas

- Não serão criadas tabelas novas nem alterações no banco.
- Não serão alterados outros relatórios (como "Prestação de Contas"), que já possui seu próprio filtro de conta bancária.
- O filtro seguirá o mesmo padrão visual da aba `Movimentações`.
