# Aba "Entregas" no detalhe do contrato

Adicionar uma terceira aba em Contratos > Ver contrato, ao lado de "Produtos e Produções" e "App do Cliente", mostrando o histórico de entregas realizadas naquele contrato.

## O que a aba mostra

Cards de resumo no topo:
- Total entregue (quantidade por unidade) e valor entregue estimado
- Percentual de execução do contrato
- Número de entregas registradas e data da última entrega

Tabela de entregas (uma linha por produção vinculada ao contrato), ordenada da mais recente para a mais antiga:
- Data da entrega (data da produção)
- Produtor
- Produto e unidade
- Quantidade entregue no contrato
- Qualidade
- Data do registro/vinculação
- Valor da entrega (quantidade x valor unitário do produto no contrato)

Filtros simples: por produto e por período (data inicial/final), além de um agrupamento opcional por produtor.

Exportação: botão para baixar a lista filtrada em XLSX, usando o utilitário de exportação já existente no projeto.

Se o contrato ainda não tiver entregas, exibir estado vazio orientando a vincular produções na aba "Produtos e Produções".

## Detalhes técnicos

- Fonte de dados: `production_contract_links` já carregado em `fetchContractDetails` de `src/pages/ContractDetails.tsx` (traz `member_production` com produtor, data, quantidade, unidade, qualidade). Nenhuma consulta nova nem alteração de banco é necessária — os dados são achatados dos produtos para uma lista única de entregas.
- Valor por entrega calculado com `value_per_unit` do `contract_products` correspondente.
- Novo componente `src/components/contracts/ContractDeliveriesTab.tsx` recebendo `products` (com `production_links`) por props; `ContractDetails.tsx` apenas adiciona `<TabsTrigger value="entregas">Entregas</TabsTrigger>` e o `TabsContent`.
- Exportação via `src/utils/xlsxExport.ts`; formatação de datas em pt-BR e moeda em BRL, seguindo o padrão da página.
- Somente leitura: a aba não altera vínculos (desvincular continua na aba de produtos).
