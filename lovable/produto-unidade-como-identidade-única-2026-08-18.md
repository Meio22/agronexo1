# Produto + unidade como identidade única

Hoje o produto é identificado apenas pelo **nome** em quase todo o sistema (produção, contratos, estoque, relatórios). Como já existem cadastros iguais em unidades diferentes (ex.: CHEIRO VERDE em `kg` e em `un`, COUVE em `kg` e `un`), esses registros se misturam: a produção em unidade vai parar no mesmo saldo do contrato em quilo, e os painéis somam quantidades de unidades diferentes.

O objetivo é passar a tratar **nome + unidade** como produtos distintos em toda a jornada.

## O que muda para o usuário

- Em todo seletor de produto o item aparece como `CHEIRO VERDE (UN)` e `CHEIRO VERDE (KG)` — escolhas separadas, sem ambiguidade.
- Ao aceitar uma produção e vinculá-la a um contrato, só aparecem itens de contrato do **mesmo produto e mesma unidade**. Se houver saldo apenas em outra unidade, o sistema avisa em vez de vincular errado.
- Filtros de produto (produção, estoque, relatórios) passam a filtrar por produto+unidade.
- Consolidações e gráficos deixam de somar `kg` com `un` na mesma linha.
- No cadastro de produtos, tentar salvar um nome já existente **com a mesma unidade** é bloqueado (duplicidade); com unidade diferente é permitido.

## Escopo técnico

Chave lógica: `chave = normalizar(nome) + '|' + normalizar(unidade)` (helper novo em `src/utils/productKey.ts`, com `formatProductLabel(name, unit)` para exibição).

Ajustes:

1. `src/components/ProductionForm.tsx` — seletor passa a usar `product.id` como valor e a preencher `product_type` + `unit` a partir do produto escolhido (hoje o `value` é o nome, o que colide entre duplicados).
2. `src/components/ProductionFilters.tsx` e `src/pages/Production.tsx` — lista de produtos e filtro por produto passam a considerar nome+unidade; rótulo com unidade.
3. `src/components/AcceptProductionModal.tsx` e `src/components/LinkProductionToContractModal.tsx` — o casamento com `contract_products` passa a comparar nome **e** unidade; mensagem explícita quando só existe saldo em outra unidade.
4. `src/components/ContractProductsModal.tsx` — ao escolher o produto, a unidade vem travada do cadastro; produtos iguais em unidades diferentes viram linhas separadas.
5. `src/components/dashboard/ProductConsolidation.tsx`, `SupplyDemandChart.tsx`, `ProductMetricsCards.tsx` — agrupar por nome+unidade (parte já normaliza unidade; padronizar via helper).
6. Estoque e vendas (`useStock.ts`, `EstoqueVendasTab.tsx`, `TransferToStockModal.tsx`, `RouteStockItemsModal.tsx`) — agrupamento e busca por produto+unidade.
7. Cadastro de produtos — validação de duplicidade por (nome, unidade) em vez de só nome; índice único correspondente por organização no banco.

## Dados existentes

Nenhum registro histórico é reescrito. Produções/contratos antigos continuam como estão; a separação passa a valer para as buscas e vínculos a partir de agora. Se depois for identificado registro com unidade divergente da do cadastro, corrigimos pontualmente.
