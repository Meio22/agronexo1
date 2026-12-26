# Entregas das rotas de saída não estão sendo lançadas nos contratos

## O que foi verificado

- Contrato **PNAE- NAZARÉ COOAFETO**: 400 kg de FARINHA DE PUBA, com 300 kg registrados. A rota de saída **004-PNAE-Nazaré de 06/08** entregou **100 kg** ao ponto "Secretária de Educação - Nazaré", mas nada foi lançado no contrato.
- O problema **não é só desse contrato**: todas as rotas de saída concluídas estão na mesma situação. Ex.: 003 - PNAE Darcinópolis (18/08, 6 itens), 002-PNAE Darcinópolis (10/08, 6 itens), 005 Cz Dois Irmãos (27/07, vários itens) — nenhuma gerou vínculo de entrega em contrato.
- Causa: a rota de saída consome **itens de estoque**, e o vínculo de execução do contrato hoje só existe para **produções** (`production_contract_links`). Quando o item de estoque não tem produção de origem (lançamento manual), não há como registrar a execução — e mesmo quando tem, a conclusão da rota não cria vínculo nenhum.

## O que será feito

### 1. Permitir que a rota de saída alimente o contrato

- No modal de itens da rota de saída, cada item ganha um campo **"Contrato"** com os contratos ativos que tenham saldo daquele produto+unidade; pré-selecionado quando houver um único candidato.
- Ao **concluir a rota**, os itens com contrato selecionado geram automaticamente o registro de entrega, com a **data da rota**, e atualizam o executado do contrato.
- Itens de estoque sem produção de origem passam a poder ser vinculados (é o caso da maioria das entregas atuais).
- Se um item tiver contrato compatível e nenhum selecionado, aviso antes de concluir a rota (sem bloquear, para vendas avulsas).

### 2. Revisar e corrigir o histórico de todos os contratos

- Nova tela/aba de **Reconciliação de Entregas** (dentro de Reconciliação de Contratos) listando **todas as rotas de saída concluídas cujos itens não geraram entrega em contrato**, com sugestão automática de contrato por produto+unidade+ponto de entrega.
- Ação de vincular item a item e ação **"Vincular todos os sugeridos"**, para regularizar de uma vez as rotas de 27/07, 06/08, 10/08 e 18/08 e as demais que aparecerem.
- Após o vínculo, o executado do contrato e a aba **Entregas** passam a mostrar a entrega com a data da rota.
- A entrega de 06/08 do contrato de Nazaré (100 kg) será regularizada nesse mesmo processo, fechando o contrato em 400/400 kg.

## Detalhes técnicos

- `production_contract_links` ganha colunas opcionais `stock_item_id`, `delivery_route_out_id` e `delivered_at`, com `production_id` passando a aceitar nulo quando a origem for estoque; a trigger de `used_quantity` é ajustada para cobrir as duas origens e o cálculo de saldo continua o mesmo.
- Frontend: `src/components/RouteStockItemsModal.tsx` (seleção de contrato por item), `src/hooks/useDeliveryRoutesOut.ts` (criação dos vínculos na conclusão da rota), `src/pages/ReconciliacaoContratos.tsx` (novo bloco de rotas concluídas sem vínculo, com sugestão e vínculo em lote), `src/components/contracts/ContractDeliveriesTab.tsx` e `src/pages/ContractDetails.tsx` (exibir entregas originadas de estoque/rota, usando `delivered_at` e mostrando a rota como origem).
- A regularização do histórico é feita pela tela (com conferência do usuário), não por atualização silenciosa em banco — assim cada vínculo fica auditável e reversível.
