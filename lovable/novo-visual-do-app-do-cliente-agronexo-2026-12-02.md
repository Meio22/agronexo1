# Novo visual do App do Cliente (Agronexo)

Só aparência e organização. Login, pedidos, cancelamento e a regra de vigência do contrato continuam como estão.

## Estrutura geral
```text
┌ Barra petróleo: logo · nome da cooperativa · cliente · Sair ┐
├ Faixa petróleo com curva âmbar: título da tela + vigência   ┤
│ Conteúdo em fundo cinza-claro, cartões brancos              │
└ No celular: menu fixo embaixo (Início · Contrato · Solicitar · Pedidos) ┘
```
- Computador: abas logo abaixo da faixa, com sublinhado âmbar (hoje ficam dentro da barra colorida e quase somem).
- Celular: menu fixo na parte de baixo, com ícones grandes, como num aplicativo. "Solicitar" fica em destaque âmbar.
- Cores Agronexo fixas: petróleo, âmbar só nos destaques, verde para "entregue", laranja para alertas.

## Início (painel)
- Cartão de vigência: início → término, barra de tempo decorrido, "faltam X dias". Fica laranja quando faltar menos de 30 dias.
- 3 números grandes: Contratado · Entregue (verde) · Saldo a entregar, com barra de execução geral.
- "Próximas entregas": pedidos em andamento com etiqueta de situação (Solicitado, Aprovado, Em rota).
- "Saldo por produto": lista curta com barra de progresso e "ver contrato completo".
- Botão âmbar "Solicitar entrega" sempre visível.

## Meu contrato
- Resumo no topo (valor contratado, entregue, saldo) antes da lista. Hoje fica no fim.
- Computador: tabela com colunas agrupadas e o "Disponível" em destaque.
- Celular: um cartão por produto (nome, barra de execução, contratado/entregue/disponível), sem rolagem lateral.

## Solicitar entrega
- Passos claros: 1 data → 2 produtos e quantidades (mostrando o disponível de cada um) → 3 revisão com o total. O mesmo envio de hoje.

## Meus pedidos
- Filtro por situação (Todos, Em andamento, Entregues, Cancelados).
- Cartões com etiqueta de situação colorida, data de entrega em destaque, itens e total. Retorno da cooperativa em caixa própria.

## Login do cliente
- Mesmo estilo da tela da cooperativa: painel petróleo com logo e o formulário ao lado. No celular, só o formulário com o logo no topo.

## Detalhes técnicos
- Arquivos: `ClientPortalLayout.tsx`, `ClientDashboard.tsx`, `ClientContractPage.tsx`, `ClientNewRequest.tsx`, `ClientRequests.tsx`, `ClientLogin.tsx`. Os dados vêm de `useClientContractData` e `useClientPortal`, sem mudanças.
- O layout do cliente não usa `.app-main`, então a faixa será um componente local (`ClientPageBand`) com os tokens `band`/`cta`.
- Etiquetas de situação passam a usar as variantes ok/warn/bad/brand/neutral do Badge (mapear `REQUEST_STATUS`).
- Os dias restantes vêm da função pura `contractTimeline(start, end, today)` em `src/lib/contractInForce.ts`, com teste Vitest para o limite de 30 dias.
- Deixa de usar a `app_primary_color` da cooperativa no App do Cliente e passa a usar a paleta Agronexo. O logo da cooperativa continua.
