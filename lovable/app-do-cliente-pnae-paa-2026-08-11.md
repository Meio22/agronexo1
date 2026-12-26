# App do Cliente PNAE/PAA

Portal próprio para o comprador institucional (prefeitura/entidade) acompanhar o contrato e solicitar entregas, totalmente sincronizado com Contratos e Logística.

## Acesso

- Endereço próprio por cooperativa: `/:slug/cliente` (login em `/:slug/cliente/login`), no mesmo padrão do app do cooperado.
- Usa o cadastro de **Usuários Externos** que já existe: cada usuário é vinculado a um contrato. Novo limite: **no máximo 2 usuários ativos por contrato** — ao tentar criar o terceiro, o sistema bloqueia com mensagem clara.
- O login valida que o usuário é externo, está ativo e que o contrato pertence à cooperativa do endereço acessado.
- A gestão dos usuários continua em Configurações → Usuários Externos, agora mostrando "1 de 2 acessos" por contrato e o link do portal para enviar ao cliente.

## Telas do cliente

1. **Início** — cartões com valor total do contrato, valor já entregue, saldo a entregar, percentual de execução e vigência; lista das próximas entregas agendadas.
2. **Meu contrato** — tabela de produtos do contrato: quantidade contratada, entregue, pendente, preço unitário, valor entregue e valor pendente, com barra de progresso por item.
3. **Solicitar entrega** — o cliente monta o pedido a partir dos **itens pendentes do contrato**: escolhe produtos, informa a quantidade (limitada ao saldo), a data desejada e o ponto de entrega, e envia. Se um item tiver estoque disponível na cooperativa, isso aparece como indicação.
4. **Meus pedidos** — histórico com status (Solicitado, Aprovado, Em rota, Entregue, Recusado), itens, data solicitada e observações da cooperativa.

## Lado da cooperativa (sistema de gestão)

- Nova aba **Pedidos de clientes** em Logística, com a fila de solicitações pendentes.
- Ao aprovar, a cooperativa define data, motorista/veículo e centro de distribuição, e o pedido vira uma **rota de entrega** ligada ao pedido e ao contrato. Recusar exige um motivo, que fica visível ao cliente.
- Quando a rota é concluída, o pedido passa a "Entregue" e o avanço aparece na evolução do contrato do cliente.
- Notificação (sino) para administradores quando entra um novo pedido.

## Regras

- O cliente só enxerga o próprio contrato — produtos, valores, pontos de entrega e pedidos daquele contrato.
- Quantidade solicitada nunca pode passar o saldo pendente do item, considerando pedidos já em aberto.
- Valores financeiros ficam visíveis para o cliente (unitário, entregue e saldo).

## Detalhes técnicos

**Banco de dados (migração):**
- `client_delivery_requests`: `organization_id`, `contract_id`, `requested_by` (user), `delivery_point_id`, `requested_date`, `status`, `notes`, `review_notes`, `reviewed_by`, `reviewed_at`, `delivery_route_out_id`.
- `client_delivery_request_items`: `request_id`, `contract_product_id`, `product_type`, `quantity`, `unit`, `value_per_unit`.
- RLS: cliente externo lê/insere apenas nas linhas cujo `contract_id` = `get_user_contract(auth.uid())`; usuários da organização (via `user_has_org_access`) leem e atualizam tudo da própria organização. GRANTs para `authenticated` e `service_role`.
- Trigger/índice único parcial em `external_users` garantindo no máximo 2 registros ativos por `contract_id`.

**Frontend:**
- `src/components/client/ClientPortalLayout.tsx`, `ProtectedClientRoute.tsx`, `src/contexts/ClientPortalContext.tsx` (resolve organização pelo slug com `resolve-org-by-slug` e valida o vínculo do usuário).
- Páginas em `src/pages/client/`: `ClientLogin`, `ClientHome`, `ClientContract`, `ClientNewRequest`, `ClientRequests`.
- Hook `src/hooks/useClientContract.ts` agregando `contracts`, `contract_products`, `production_contract_links` e pedidos em aberto para calcular entregue/pendente.
- Rotas em `src/App.tsx` sob `/:slug/cliente/*`.
- Aba de gestão: `src/components/logistics/ClientRequestsTab.tsx` incluída em `src/pages/Logistics.tsx`, reaproveitando `useDeliveryRoutesOut` para criar a rota na aprovação.
- `ExternalUserModal`/`ExternalUsersTab`: validação do limite de 2 usuários e exibição do link do portal.
