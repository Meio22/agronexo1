# Filtros de data em Movimentações Financeiras

## Situação atual (verificada)

- A página `Fluxo de Caixa` mantém os filtros (`tipo`, `projeto`, `titular`, `data inicial`, `data final`) no componente pai e os repassa para a aba `Movimentações` e para os cards de resumo.
- As colunas `cash_inflows.receipt_date` e `cash_outflows.payment_date` são do tipo `date`, e o volume atual (23 receitas / 297 despesas) está abaixo do limite de 1000 linhas do PostgREST — ou seja, não é truncamento de dados.
- A causa exata da falha relatada ainda **não está confirmada**: o código de filtragem existe e, na leitura, deveria funcionar. Por isso o primeiro passo é reproduzir na tela antes de corrigir.

## O que será feito

1. **Reproduzir e diagnosticar**: abrir a página, aplicar data inicial/final e observar se a lista e os cards mudam, capturando o comportamento real (ordem de renderização, valores enviados pelos inputs, período efetivo aplicado).
2. **Tornar o filtro de período confiável**: passar o intervalo de datas para as próprias consultas ao banco (em vez de filtrar apenas em memória), garantindo que lista e dashboard usem exatamente o mesmo período.
3. **Adicionar filtro de meses com múltipla seleção**: um seletor "Meses" onde é possível marcar vários meses (ex.: Jan, Fev, Mai) dentro do ano escolhido. Regras:
   - seletor de **Ano** + lista de 12 meses com caixas de seleção, além de "Todos"/"Limpar";
   - meses selecionados e intervalo de datas são combináveis: o intervalo restringe ainda mais o resultado;
   - o rótulo do botão mostra o resumo ("3 meses selecionados").
4. **Sincronizar o dashboard**: os cards de resumo passam a considerar os meses selecionados junto com os demais filtros, com o rótulo de período refletindo a seleção.
5. **Botão "Limpar filtros"** para voltar ao padrão (mês corrente).

## Detalhes técnicos

- `src/components/cashflow/CashMovementsTab.tsx`: incluir `months: string[]` e `year: string` em `MovementFilters`; mover o recorte de data para as queries (`gte`/`lte` em `receipt_date` / `payment_date`) com as datas na chave do React Query; aplicar o filtro de meses sobre o campo de data normalizado (`date.slice(0,7)`).
- Novo componente `src/components/cashflow/MonthMultiSelect.tsx` (Popover + Checkbox do shadcn) para a seleção múltipla de meses.
- `src/pages/CashFlow.tsx`: estado dos filtros estendido; cálculo do período efetivo derivado de ano/meses quando houver seleção; as queries `cash-inflows-monthly` / `cash-outflows-monthly` passam a filtrar pelos mesmos critérios usados na lista.
- Sem alterações de banco de dados.
