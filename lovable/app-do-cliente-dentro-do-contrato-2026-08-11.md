# App do Cliente dentro do Contrato

Cada contrato passa a ter sua própria área "App do Cliente", onde a cooperativa cria os acessos do comprador e acompanha os pedidos daquele contrato.

## O que muda

**Na página do contrato (Contratos → abrir contrato)**
- Nova aba/seção **App do Cliente**, dividida em dois blocos:
  1. **Acessos do cliente** — lista dos usuários externos vinculados a este contrato, com indicador "1 de 2 acessos". Botões para criar, editar (nome/e-mail/ativo) e remover acesso. Ao atingir 2 acessos ativos, o botão de criar fica desabilitado com aviso.
  2. **Link do portal** — endereço `/{slug}/cliente/login` da cooperativa, com botão de copiar para enviar ao cliente.
  3. **Pedidos deste contrato** — mesma visualização usada em Estoque e Logística, porém filtrada apenas pelos pedidos do contrato aberto: status, itens, data solicitada, observações, e as ações de aprovar/recusar/marcar entregue.

**Em Configurações → Usuários Externos**
- A criação/edição sai daí. A aba passa a ser apenas uma lista consolidada (usuário, e-mail, contrato, status) com um link "Gerenciar" que leva à aba App do Cliente do contrato correspondente.

**Em Estoque e Logística**
- A aba **Pedidos de Clientes** continua exatamente como está (visão geral de todos os contratos). Nada é removido.

## Regras mantidas

- Máximo de 2 usuários ativos por contrato (já garantido no banco).
- O cliente só enxerga o próprio contrato no portal.
- Aprovar/recusar continua exigindo observação no caso de recusa.

## Detalhes técnicos

- Sem migração de banco — usa `external_users`, `client_delivery_requests` e `client_delivery_request_items` já existentes.
- Novo `src/components/contracts/ContractClientAppTab.tsx`: gerencia acessos (consulta `external_users` por `contract_id`, cria via edge function `create-user` como hoje no `ExternalUserModal`) e monta o link do portal a partir do slug da organização.
- `src/components/logistics/ClientRequestsTab.tsx` ganha prop opcional `contractId`; quando informada, filtra a query por contrato e oculta a coluna/label de contrato. A página de Logística segue chamando sem prop.
- `src/pages/ContractDetails.tsx` passa a usar `Tabs` (Produtos/Vinculações existentes + App do Cliente) e renderiza os dois componentes.
- `src/components/ExternalUserModal.tsx` recebe `contractId` fixo quando aberto pela página do contrato (seletor de contrato oculto).
- `src/components/ExternalUsersTab.tsx` vira somente leitura, com link para `/contracts/{id}`.
