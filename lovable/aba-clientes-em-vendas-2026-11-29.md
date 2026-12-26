# Aba Clientes em Vendas

## O que muda para o usuário
Nova aba **Clientes** em Vendas (ao lado de Pedidos WhatsApp), com uma lista única de clientes da cooperativa:
- **Clientes cadastrados**: os mesmos usados na emissão de NF. Dá para criar, editar e excluir manualmente (nome, CPF/CNPJ, telefone, e-mail, endereço, observações).
- **Clientes de pedidos**: quem já comprou pelo catálogo ou pelo WhatsApp aparece automaticamente, agrupado pelo telefone.
- Quando o telefone de um pedido bate com o de um cliente cadastrado, aparece uma linha só.
- Cada cliente mostra: origem (Cadastro / Catálogo / WhatsApp, como etiquetas), número de pedidos, total comprado e data da última compra.
- Busca por nome, telefone ou documento e filtro por origem.
- Ao abrir um cliente: dados e histórico de pedidos (data, origem, status, valor).
- Cliente que só veio de pedido tem o botão **"Cadastrar"**, que abre o formulário já preenchido com nome e telefone.

Nenhuma outra aba ou função muda.

## Detalhes técnicos
- Sem mudança no banco: usa `nfe_destinatarios` (CRUD, já com RLS por organização) e leitura de `pedidos_catalogo` e `pedidos_whatsapp`, filtrados por `useOrganizationId`.
- Junção por telefone normalizado (só dígitos, sem 55 inicial) em função pura `src/lib/clientes.ts`, com teste (junção, soma de total, última compra, contagem).
- Novos componentes em `src/components/vendas/clientes/` (ClientesTab, ClienteDialog, ClienteDetalhe); formulário reaproveita os campos de `DestinatariosManager`.
- Campos únicos vazios enviados como `null`.
- Visual: cards brancos, badges pill (brand/neutral), botão âmbar.
