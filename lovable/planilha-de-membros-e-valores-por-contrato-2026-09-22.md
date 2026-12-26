# Planilha de membros e valores por contrato

Criar, na página de Contratos, a exportação de uma planilha Excel com todos os cooperados e o quanto cada um entregou/recebeu — em cada contrato e no total geral.

## O que será gerado

Um botão "Exportar planilha de membros" no topo da página de Contratos, abrindo uma janela com filtros (período, contrato, apenas contratos ativos) e gerando um arquivo `.xlsx` com 3 abas:

1. **Resumo por membro** — uma linha por cooperado, somando todos os contratos:
   nome, CPF, nº de matrícula, comunidade, quantidade total entregue (por unidade), nº de entregas, nº de contratos em que participou, valor total.

2. **Membro por contrato** — uma linha para cada combinação membro + contrato:
   contrato, comprador/tipo, membro, quantidade, unidade, nº de entregas, primeira e última entrega, valor.

3. **Detalhado** — uma linha por entrega: data, contrato, membro, produto, unidade, quantidade, valor unitário, valor.

Ao final de cada aba, uma linha de total.

## Origem dos números

O valor de cada membro é calculado como quantidade vinculada ao contrato × valor unitário do produto no contrato (mesma regra já usada na aba "Entregas" de cada contrato). Entregas sem membro identificado aparecem como "Não identificado", para que a soma das abas bata com o total do contrato.

## Detalhes técnicos

- Novo hook `src/hooks/useContractMembersReport.ts`: consulta `contract_products` (com `contracts`) e `production_contract_links`, com join em `member_production` → `members` (nome, CPF, matrícula, comunidade), filtrando por `organization_id`. Usa `source_member_name` como fallback quando não há produção vinculada.
- Novo componente `src/components/contracts/ContractMembersExportDialog.tsx` com os filtros e o disparo da exportação.
- Nova função utilitária `exportMultiSheetXLSX` em `src/utils/xlsxExport.ts` (o utilitário atual só gera uma aba), reutilizando a formatação de data/moeda existente.
- Botão adicionado em `src/pages/Contracts.tsx`, ao lado das ações do cabeçalho.
- Chave de agrupamento por membro: `member_id` quando existir; caso contrário, nome normalizado.
