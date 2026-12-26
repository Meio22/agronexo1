# Corrigir o pedido pelo link do catálogo

## O que encontrei
- O pedido pelo link **não está sendo salvo**. Só existe 1 pedido registrado, de 08/04/2026.
- Na hora de enviar, o sistema grava o pedido e pede de volta o número dele. Quem compra pelo link não tem login, e o banco não deixa um visitante ler o pedido. Por isso o banco recusa a gravação inteira.
- O erro fica escondido: o cliente vê "Pedido enviado" e o WhatsApp abre, mas o pedido não aparece para a cooperativa.

## O que vou fazer
1. Gerar o número do pedido no próprio navegador e gravar o pedido sem pedir nada de volta ao banco. Assim o visitante continua sem acesso aos pedidos.
2. Mostrar uma mensagem clara quando a gravação falhar, em vez de dizer que deu certo.
3. Colocar o número do pedido na mensagem do WhatsApp.
4. Testar no navegador: abrir o catálogo da Cooafeto, montar um carrinho, enviar e conferir se o pedido aparece no banco. Depois apagar esse pedido de teste.

## Detalhes técnicos
- `CatalogoCheckout.tsx`: `id = crypto.randomUUID()` no insert, remover `.select().single()`, checar `error` e exibir toast.
- Nenhuma mudança nas regras de acesso (o INSERT público já existe; SELECT continua só para membros da organização).
