# Entregas da cooperativa no App do Cliente

## O que acontece hoje
"Meus pedidos" mostra só as solicitações feitas pelo próprio app. As entregas que a cooperativa registra no sistema, ao vincular produções ao contrato, já entram no total "Entregue". Mas o cliente não vê nenhuma delas como entrega. No contrato aberto agora há 36 desses registros: 12 com rota e data de entrega e 24 vinculados sem rota.

## O que muda
- **Meus pedidos:** passa a listar também as entregas registradas pela cooperativa, com a etiqueta verde "Entregue" e a marca "Registrado pela cooperativa".
- **Agrupamento:** cada entrega reúne os itens por rota de entrega. Quando não há rota, reúne pela data do registro. Cada uma mostra data, produtos, quantidades e valor.
- **Sem duplicar:** a entrega ligada a um pedido feito pelo app aparece uma vez só, dentro do próprio pedido.
- **Filtro:** "Entregues" mostra os dois tipos.
- **Início:** ganha um bloco "Últimas entregas" com as 3 mais recentes.
- **Vigência:** o cliente só vê entregas do seu contrato e apenas enquanto ele estiver em vigência, a mesma regra de hoje.

## Detalhes técnicos
- O cliente não tem permissão de leitura em `production_contract_links` (policies só para membros da organização). Não abrir a tabela. Criar uma função `SECURITY DEFINER` `get_my_contract_deliveries()` (`authenticated`) que usa `get_user_contract(auth.uid())` e retorna:
  - por link: `id`, `contract_product_id`, `product_type`, `unit`, `linked_quantity`, `value_per_unit`, `delivered_at`, `created_at`, `delivery_route_out_id`, `route_code`, `route_date`.
  - Sem nome de produtor nem dados internos.
- `useClientContractData`: chamar a RPC e agrupar com a função pura `groupDeliveries(links, requests)` em `src/lib/clientDeliveries.ts`.
  - A chave do grupo é `delivery_route_out_id`, ou o dia de `delivered_at ?? created_at`.
  - Os grupos cuja rota coincide com `delivery_route_out_id` de uma solicitação do app são descartados.
  - Testes em Vitest cobrem o agrupamento e a deduplicação.
- `ClientRequests.tsx`: lista única ordenada por data com os dois tipos (sem botão cancelar nas da cooperativa). `ClientDashboard.tsx`: bloco "Últimas entregas".
- Registrar a regra no AGENTS.md.
